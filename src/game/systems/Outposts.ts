import * as THREE from 'three';
import { WORLD } from '../config';
import { OUTPOST, OUTPOST_ISLAND_NAME, OUTPOST_PRODUCTION, type OutpostIsland } from '../data/outposts';
import { itemName } from '../data/items';
import { CharacterModel } from '../entities/CharacterModel';
import { boxGeo, clothTexture, woodTexture } from '../world/textures';
import { Inv } from './Inventory';
import { disposeObject } from '../core/dispose';
import type { OutpostState } from '../state/types';
import type { PlacedPiece } from './Building';
import type { Game } from '../Game';

interface Route {
  points: THREE.Vector3[];
  length: number;
}

interface Worker {
  model: CharacterModel;
  /** where they work, and the hall's porch where they bring what they made */
  spot: THREE.Vector3;
  porch: THREE.Vector3;
  phase: number;
}

interface Visual {
  island: OutpostIsland;
  workers: Worker[];
  boat: THREE.Group;
}

/** A settler's day in a loop: work at the spot, carry it to the hall, rest a moment, walk back. */
const WORK_CYCLE = { work: 6, walk: 2.5, rest: 2 };

/**
 * Outposts: an 개척 본부 on the ember, frost or coral isle. Send settlers from the home village; each
 * produces that island's goods every day. With a dock at home, a cargo boat leaves the outpost every
 * morning and sails the goods into the village warehouse — through pirate waters on the coral route.
 */
export class OutpostSystem {
  private visuals = new Map<OutpostIsland, Visual>();
  private routes = new Map<string, Route>();
  private lastHour = -1;

  constructor(private game: Game) {}

  private get all(): Record<string, OutpostState> {
    const st = this.game.state;
    if (!st.outposts) st.outposts = {};
    return st.outposts;
  }

  private hallCache = new Map<OutpostIsland, PlacedPiece | null>();
  private hallVersion = -1;

  /** The outpost hall on an island, if built (looked up again only when buildings change). */
  hall(island: OutpostIsland): PlacedPiece | null {
    const B = this.game.building;
    if (B.version !== this.hallVersion) {
      this.hallVersion = B.version;
      this.hallCache.clear();
      for (const p of B.pieces.values()) {
        if (p.def.id !== 'outpost_hall') continue;
        const isl = this.game.terrain.islandId(p.state.x, p.state.z);
        if (isl && isl !== 'home') this.hallCache.set(isl, p);
      }
    }
    return this.hallCache.get(island) ?? null;
  }

  islandOf(piece: PlacedPiece): OutpostIsland | null {
    const id = this.game.terrain.islandId(piece.state.x, piece.state.z);
    return id && id !== 'home' ? id : null;
  }

  state(island: OutpostIsland): OutpostState {
    const all = this.all;
    if (!all[island]) all[island] = { workers: [], stock: {}, lastDay: this.game.env.day, cargoDay: 0, transit: null, produced: 0, delivered: 0 };
    return all[island];
  }

  active(): OutpostIsland[] {
    return (['ember', 'frost', 'coral'] as OutpostIsland[]).filter((k) => this.hall(k));
  }

  stockTotal(o: OutpostState): number {
    return Object.values(o.stock).reduce((a, b) => a + b, 0);
  }

  /** A dock on the home island (the cargo boat's destination). */
  homeDock(): PlacedPiece | null {
    const docks = [...this.game.building.pieces.values()].filter((p) => p.def.id === 'dock' && this.game.terrain.islandId(p.state.x, p.state.z) === 'home');
    if (!docks.length) return null;
    return docks.find((d) => this.game.settlement.inRadius(d.state.x, d.state.z)) ?? docks[0];
  }

  // ── settlers ────────────────────────────────────────────
  dispatch(island: OutpostIsland): boolean {
    const game = this.game;
    const o = this.state(island);
    const set = game.state.settlement;
    if (!this.hall(island)) return false;
    if (o.workers.length >= OUTPOST.maxWorkers) {
      game.events.emit('notify', { text: `개척지에는 ${OUTPOST.maxWorkers}명까지 보낼 수 있습니다`, kind: 'warn' });
      return false;
    }
    const v = set.villagers.find((x) => !x.job && !x.down) ?? null;
    if (!v) {
      game.events.emit('notify', { text: '보낼 수 있는 무직 주민이 없습니다 (마을 관리에서 직업을 해제하세요)', kind: 'warn' });
      game.audio.play('deny');
      return false;
    }
    set.villagers = set.villagers.filter((x) => x !== v);
    v.homeId = null;
    v.workId = null;
    o.workers.push(v);
    game.settlement.log(`${v.name}이(가) ${OUTPOST_ISLAND_NAME[island]} 개척지로 떠났습니다.`);
    game.events.emit('notify', { text: `${v.name}을(를) ${OUTPOST_ISLAND_NAME[island]} 개척지로 보냈다`, kind: 'info' });
    game.villagers.sync();
    this.rebuildVisual(island);
    const c = game.state.counters;
    c['outpost:workers'] = Math.max(c['outpost:workers'] ?? 0, this.totalWorkers());
    game.quests.check();
    game.bridge.bump();
    return true;
  }

  recall(island: OutpostIsland, id: number): boolean {
    const game = this.game;
    const o = this.state(island);
    const v = o.workers.find((w) => w.id === id);
    if (!v) return false;
    const set = game.state.settlement;
    if (set.villagers.length >= game.settlement.capacity()) {
      game.events.emit('notify', { text: '고향 마을에 빈 침대가 없습니다', kind: 'warn' });
      return false;
    }
    o.workers = o.workers.filter((w) => w !== v);
    const c = game.settlement.center();
    if (c) {
      v.x = c.x + 2;
      v.z = c.z + 2;
      v.y = game.terrain.heightAt(v.x, v.z);
    }
    set.villagers.push(v);
    game.settlement.log(`${v.name}이(가) 개척지에서 돌아왔습니다.`);
    game.villagers.sync();
    game.settlement.refresh();
    this.rebuildVisual(island);
    game.bridge.bump();
    return true;
  }

  totalWorkers(): number {
    return Object.values(this.all).reduce((a, o) => a + o.workers.length, 0);
  }

  /** Take everything in the outpost's stock into the inventory (as much as fits). */
  takeStock(island: OutpostIsland): number {
    const game = this.game;
    const o = this.state(island);
    let moved = 0;
    for (const [id, n] of Object.entries(o.stock)) {
      const got = n - Inv.add(game.state.player.inventory, id, n); // add() returns what did not fit
      moved += got;
      o.stock[id] = n - got;
      if (o.stock[id] <= 0) delete o.stock[id];
    }
    if (moved > 0) game.audio.play('pickup');
    game.bridge.bump();
    return moved;
  }

  // ── production ──────────────────────────────────────────
  /** One day of work at an outpost (also used by tests). */
  produce(island: OutpostIsland) {
    const o = this.state(island);
    if (!this.hall(island) || o.workers.length === 0) return;
    let full = false;
    for (let w = 0; w < o.workers.length; w++) {
      for (const p of OUTPOST_PRODUCTION[island]) {
        if (p.chance !== undefined && Math.random() > p.chance) continue;
        if (this.stockTotal(o) + p.qty > OUTPOST.stockCap) {
          full = true;
          continue;
        }
        o.stock[p.item] = (o.stock[p.item] ?? 0) + p.qty;
        o.produced += p.qty;
      }
    }
    if (full) this.game.events.emit('notify', { text: `${OUTPOST_ISLAND_NAME[island]} 개척지 창고가 가득 찼다 (선착장을 지어 화물선을 보내거나 직접 꺼내자)`, kind: 'warn' });
    const c = this.game.state.counters;
    c['outpost:produced'] = Object.values(this.all).reduce((a, x) => a + x.produced, 0);
  }

  // ── cargo route ─────────────────────────────────────────
  /** Sea route from the outpost to the home dock (straight across open water, with one detour if land is in the way). */
  route(island: OutpostIsland): Route | null {
    const hall = this.hall(island);
    const dock = this.homeDock();
    if (!hall || !dock) return null;
    const key = `${island}:${hall.state.id}:${dock.state.id}`;
    const cached = this.routes.get(key);
    if (cached) return cached;
    const T = this.game.terrain;
    // nearest deep water to the outpost
    let start: THREE.Vector3 | null = null;
    for (let r = 10; r <= 140 && !start; r += 6) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = hall.state.x + Math.cos(a) * r;
        const z = hall.state.z + Math.sin(a) * r;
        if (T.heightAt(x, z) < -3) {
          start = new THREE.Vector3(x, 0, z);
          break;
        }
      }
    }
    if (!start) return null;
    const s = Math.sin(dock.state.rot);
    const c = Math.cos(dock.state.rot);
    const end = new THREE.Vector3(dock.state.x + s * 4.5 + c * 3.4, 0, dock.state.z + c * 4.5 - s * 3.4);
    const clear = (a: THREE.Vector3, b: THREE.Vector3) => {
      const n = Math.ceil(a.distanceTo(b) / 6);
      for (let i = 2; i < n - 2; i++) {
        const k = i / n;
        if (T.heightAt(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k) > -1.2) return false;
      }
      return true;
    };
    let points = [start, end];
    if (!clear(start, end)) {
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const perp = new THREE.Vector3(-(end.z - start.z), 0, end.x - start.x).normalize();
      let found: THREE.Vector3[] | null = null;
      for (const off of [120, -120, 220, -220, 320, -320]) {
        const w = mid.clone().addScaledVector(perp, off);
        if (clear(start, w) && clear(w, end)) {
          found = [start, w, end];
          break;
        }
      }
      points = found ?? [start, end];
    }
    let length = 0;
    for (let i = 1; i < points.length; i++) length += points[i].distanceTo(points[i - 1]);
    const r = { points, length };
    this.routes.set(key, r);
    return r;
  }

  private posOnRoute(r: Route, d: number): { pos: THREE.Vector3; yaw: number } {
    let left = d;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1];
      const b = r.points[i];
      const seg = a.distanceTo(b);
      if (left <= seg || i === r.points.length - 1) {
        const k = Math.min(1, left / seg);
        return { pos: a.clone().lerp(b, k), yaw: Math.atan2(b.x - a.x, b.z - a.z) };
      }
      left -= seg;
    }
    return { pos: r.points[0].clone(), yaw: 0 };
  }

  /** Load the outpost's stock onto the cargo boat and send it home (also used by tests). */
  sendCargo(island: OutpostIsland): boolean {
    const game = this.game;
    const o = this.state(island);
    const r = this.route(island);
    if (!r || o.transit || this.stockTotal(o) === 0) return false;
    const pirate = island === 'coral' && !game.cove.captainDefeated;
    const lit = (game.state.counters['lighthouse:lit'] ?? 0) > 0;
    const raided = pirate && Math.random() < (lit ? OUTPOST.pirateRiskLit : OUTPOST.pirateRisk);
    o.transit = { items: { ...o.stock }, t: 0, total: r.length / OUTPOST.cargoSpeed, raided, stage: 'pending', lost: false };
    o.stock = {};
    o.cargoDay = game.env.day;
    game.events.emit('notify', { text: `${OUTPOST_ISLAND_NAME[island]} 개척지에서 화물선이 출항했다`, kind: 'info' });
    return true;
  }

  private arrive(island: OutpostIsland, o: OutpostState) {
    const game = this.game;
    const t = o.transit!;
    o.transit = null;
    // older saves decided the raid at arrival
    if (t.raided && t.stage === undefined) this.takeHalf(t);
    const items = { ...t.items };
    const lost = t.lost ? ' (해적에게 절반을 빼앗겼다)' : '';
    const parts: string[] = [];
    let total = 0;
    for (const [id, n] of Object.entries(items)) {
      if (n <= 0) continue;
      const got = game.settlement.addToWarehouse(id, n);
      if (got < n) o.stock[id] = (o.stock[id] ?? 0) + (n - got); // no room: it goes back next time
      if (got > 0) parts.push(`${itemName(id)} ${got}`);
      total += got;
    }
    o.delivered += total;
    const c = game.state.counters;
    c['cargo:deliveries'] = (c['cargo:deliveries'] ?? 0) + 1;
    c['cargo:items'] = (c['cargo:items'] ?? 0) + total;
    const kept = Object.values(items).some((n) => n > 0) && total === 0;
    const what = parts.join(', ') || (kept ? '마을 창고가 가득 차 짐을 내리지 못했다 (개척지로 되돌아감)' : '빈 배');
    game.settlement.log(`화물선 도착 (${OUTPOST_ISLAND_NAME[island]}): ${what}${lost}`);
    game.events.emit('notify', { text: `화물선 도착: ${kept ? what : parts.slice(0, 4).join(', ') || '빈 배'}${lost}`, kind: t.lost || kept ? 'warn' : 'item' });
    game.quests.check();
    game.requestAutosave();
  }

  private takeHalf(t: NonNullable<OutpostState['transit']>) {
    for (const k of Object.keys(t.items)) t.items[k] = Math.floor(t.items[k] / 2);
    t.lost = true;
    t.stage = 'done';
    const c = this.game.state.counters;
    c['cargo:raided'] = (c['cargo:raided'] ?? 0) + 1;
  }

  /** Where an outpost's cargo boat is right now (null when it is not sailing). */
  cargoPosition(island: OutpostIsland): THREE.Vector3 | null {
    const o = this.all[island];
    const r = o?.transit ? this.route(island) : null;
    if (!o?.transit || !r) return null;
    return this.posOnRoute(r, (o.transit.t / o.transit.total) * r.length).pos;
  }

  /** The escort sank the raider: the cargo is safe. */
  raidDefeated(island: OutpostIsland) {
    const t = this.all[island]?.transit;
    if (!t || t.stage !== 'fight') return;
    t.raided = false;
    t.stage = 'done';
    const c = this.game.state.counters;
    c['cargo:defended'] = (c['cargo:defended'] ?? 0) + 1;
    this.game.events.emit('banner', { title: '화물선을 지켜냈다', subtitle: `${OUTPOST_ISLAND_NAME[island]} 개척지의 화물이 무사히 고향으로 간다`, kind: 'region' });
    this.game.quests.check();
  }

  /** Halfway home, the pirates strike: an escort with a cannon can fight them off, otherwise half the cargo is lost. */
  private raidCheck(island: OutpostIsland, o: OutpostState, at: THREE.Vector3) {
    const game = this.game;
    const t = o.transit!;
    if (!t.raided || t.stage === 'done' || t.stage === undefined) return;
    const P = game.pirateShips;
    if (t.stage === 'pending' && t.t / t.total >= 0.5) {
      const B = game.boats;
      const escort = B.onBoard && !!game.state.boatCannon && Math.hypot(B.group.position.x - at.x, B.group.position.z - at.z) < 140;
      if (escort && P.spawnRaider(at.x, at.z, island)) {
        t.stage = 'fight';
        game.events.emit('banner', { title: '해적선이 화물선을 노린다', subtitle: '화물선에 닿기 전에 격침하자', kind: 'boss' });
      } else {
        this.takeHalf(t);
        game.particles.burst(at.clone().setY(1.5), 0x4a4440, 30, 4, 0.3);
        game.events.emit('notify', { text: `해적이 ${OUTPOST_ISLAND_NAME[island]} 화물선을 습격해 짐 절반을 빼앗아 갔다! (화물선을 호위하면 막을 수 있다)`, kind: 'warn' });
      }
    } else if (t.stage === 'fight') {
      // the raider caught the cargo boat
      const raider = P.ships.find((s) => s.raidOf === island && s.sinking === 0);
      if (raider && Math.hypot(raider.x - at.x, raider.z - at.z) < 9) {
        this.takeHalf(t);
        raider.raidOf = null; // now it hunts you
        game.particles.burst(at.clone().setY(1.5), 0x4a4440, 30, 4, 0.3);
        game.events.emit('notify', { text: '해적선이 화물선을 덮쳤다! 짐 절반을 빼앗겼다', kind: 'warn' });
      } else if (!raider && t.stage === 'fight') t.stage = 'done';
    }
  }

  // ── visuals ─────────────────────────────────────────────
  private makeBoat(): THREE.Group {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture('#7a5232'), roughness: 0.85 });
    const sail = new THREE.MeshStandardMaterial({ color: 0xffffff, map: clothTexture('#d8c8a0'), roughness: 0.95, side: THREE.DoubleSide });
    const hull = new THREE.Mesh(boxGeo(2.6, 1.2, 7, 2), wood);
    hull.position.y = 0.2;
    const crates = new THREE.Mesh(boxGeo(1.6, 0.8, 2.4, 1), new THREE.MeshStandardMaterial({ color: 0xa8743f, roughness: 0.9 }));
    crates.position.set(0, 1.1, -1.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5, 6), wood);
    mast.position.set(0, 3, 0.8);
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3, 1, 2), sail);
    sl.position.set(0, 3.2, 1);
    g.add(hull, crates, mast, sl);
    g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
    g.visible = false;
    return g;
  }

  private rebuildVisual(island: OutpostIsland) {
    const game = this.game;
    let v = this.visuals.get(island);
    if (!v) {
      v = { island, workers: [], boat: this.makeBoat() };
      game.scene.add(v.boat);
      this.visuals.set(island, v);
    }
    for (const w of v.workers) {
      game.scene.remove(w.model.root);
      disposeObject(w.model.root);
    }
    v.workers = [];
    const hall = this.hall(island);
    if (!hall) return;
    const o = this.state(island);
    const rot = hall.state.rot;
    const local = (lx: number, lz: number) => new THREE.Vector3(hall.state.x + lx * Math.cos(rot) + lz * Math.sin(rot), 0, hall.state.z - lx * Math.sin(rot) + lz * Math.cos(rot));
    const porch = local(0, 3.4);
    porch.y = Math.max(this.game.terrain.heightAt(porch.x, porch.z), hall.state.y);
    o.workers.forEach((w, i) => {
      const model = new CharacterModel({ shirt: [0x8a6a3a, 0x5a7a4a, 0x6a5a8a][i % 3], cape: false, skin: 0xd8a888 });
      // work spots spread around the hall, clear of the building
      const a = rot + Math.PI * 0.6 + i * 1.15;
      const spot = new THREE.Vector3(hall.state.x + Math.cos(a) * 8, 0, hall.state.z + Math.sin(a) * 8);
      spot.y = game.terrain.heightAt(spot.x, spot.z);
      model.root.position.copy(spot);
      game.scene.add(model.root);
      v!.workers.push({ model, spot, porch: porch.clone().add(new THREE.Vector3((i - 1) * 0.9, 0, 0)), phase: i * 3.1 + w.id * 0.37 });
    });
  }

  /** After loading a save. */
  refresh() {
    for (const v of this.visuals.values()) {
      for (const w of v.workers) {
        this.game.scene.remove(w.model.root);
        disposeObject(w.model.root);
      }
      this.game.scene.remove(v.boat);
      disposeObject(v.boat);
    }
    this.visuals.clear();
    this.routes.clear();
    this.lastHour = -1;
    for (const k of ['ember', 'frost', 'coral'] as OutpostIsland[]) if (this.all[k] || this.hall(k)) this.rebuildVisual(k);
  }

  private animateWorker(island: OutpostIsland, w: Worker, dt: number) {
    const C = WORK_CYCLE;
    const period = C.work + C.walk * 2 + C.rest;
    w.phase += dt;
    const t = w.phase % period;
    const root = w.model.root;
    const tool = island === 'coral' ? null : island === 'ember' ? 'pickaxe' : 'axe';
    const walk = (from: THREE.Vector3, to: THREE.Vector3, k: number) => {
      root.position.lerpVectors(from, to, k);
      root.position.y = Math.max(this.game.terrain.heightAt(root.position.x, root.position.z), from.y + (to.y - from.y) * k);
      root.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      w.model.update(dt, { state: 'move', speed: from.distanceTo(to) / C.walk, run: false, t: 0, combo: 0, tool: null });
    };
    if (t < C.work) {
      root.position.copy(w.spot);
      root.rotation.y = Math.atan2(w.spot.x - w.porch.x, w.spot.z - w.porch.z);
      w.model.update(dt, { state: island === 'coral' ? 'pick' : 'gather', speed: 0, run: false, t: (t * 0.8) % 1, combo: 0, tool });
    } else if (t < C.work + C.walk) walk(w.spot, w.porch, (t - C.work) / C.walk);
    else if (t < C.work + C.walk + C.rest) {
      root.position.copy(w.porch);
      w.model.update(dt, { state: 'idle', speed: 0, run: false, t: 0, combo: 0, tool: null });
    } else walk(w.porch, w.spot, (t - C.work - C.walk - C.rest) / C.walk);
  }

  /** The cargo boat's position (map marker). */
  cargoBoats(): { island: OutpostIsland; pos: THREE.Vector3 }[] {
    const out: { island: OutpostIsland; pos: THREE.Vector3 }[] = [];
    for (const v of this.visuals.values()) if (v.boat.visible) out.push({ island: v.island, pos: v.boat.position });
    return out;
  }

  update(dt: number) {
    const game = this.game;
    const day = game.env.day;
    const hour = Math.floor(game.env.hours);
    for (const island of ['ember', 'frost', 'coral'] as OutpostIsland[]) {
      const o = this.all[island];
      if (!o) {
        if (this.hall(island)) this.state(island);
        continue;
      }
      // the hall was torn down: the settlers come home (as many as there are beds for)
      if (o.workers.length && !this.hall(island)) {
        const set = game.state.settlement;
        const back: string[] = [];
        while (o.workers.length && set.villagers.length < game.settlement.capacity()) {
          const v = o.workers.shift()!;
          const c = game.settlement.center();
          if (c) {
            v.x = c.x + 2;
            v.z = c.z + 2;
            v.y = game.terrain.heightAt(v.x, v.z);
          }
          set.villagers.push(v);
          back.push(v.name);
        }
        if (back.length) {
          game.villagers.sync();
          game.settlement.refresh();
          this.rebuildVisual(island);
          game.settlement.log(`${OUTPOST_ISLAND_NAME[island]} 개척 본부가 사라져 ${back.join(', ')}이(가) 돌아왔습니다.`);
          game.events.emit('notify', { text: `${OUTPOST_ISLAND_NAME[island]} 개척 본부가 사라져 개척민이 고향으로 돌아왔다`, kind: 'info' });
        }
      }
      // a new day: the settlers' work lands in the stock
      if (day !== o.lastDay) {
        const days = Math.max(1, Math.min(3, day - o.lastDay));
        o.lastDay = day;
        for (let d = 0; d < days; d++) this.produce(island);
      }
      // the morning cargo run
      if (hour !== this.lastHour && hour === OUTPOST.cargoHour && o.cargoDay !== day) this.sendCargo(island);
      const v = this.visuals.get(island);
      if (o.transit) {
        o.transit.t += dt;
        const r = this.route(island);
        if (!r || o.transit.t >= o.transit.total) {
          if (v) v.boat.visible = false;
          if (r) this.arrive(island, o);
          else {
            // the dock or the hall is gone: the goods go back to the stock
            for (const [id, n] of Object.entries(o.transit.items)) o.stock[id] = (o.stock[id] ?? 0) + n;
            o.transit = null;
          }
        } else {
          const p = this.posOnRoute(r, (o.transit.t / o.transit.total) * r.length);
          this.raidCheck(island, o, p.pos);
          if (!v) continue;
          v.boat.visible = !game.inDungeon;
          v.boat.position.set(p.pos.x, WORLD.waterLevel - 0.1 + Math.sin(o.transit.t * 1.3) * 0.06, p.pos.z);
          v.boat.rotation.y = p.yaw;
        }
      } else if (v) v.boat.visible = false;
      // settlers at work
      if (v) for (const w of v.workers) this.animateWorker(island, w, dt);
    }
    this.lastHour = hour;
  }
}
