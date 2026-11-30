import * as THREE from 'three';
import { CORAL_ISLE, MAP_REGION, WORLD } from '../config';
import { BOAT_CANNON, PIRATE_SHIP } from '../data/pirates';
import { buildPirateShip, type PirateShipModel } from '../entities/ShipModels';
import { Inv } from './Inventory';
import { ringTexture } from '../world/textures';
import type { Game } from '../Game';

const G = 14; // cannonball gravity
const SHIP_HALF = 7; // half length (hit test along the keel)
const SHIP_R = 3.2;

interface Ship {
  model: PirateShipModel;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hp: number;
  reload: number;
  sinking: number; // >0 while going down
  flash: number;
  turnSign: number;
}

interface Shot {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** pirate shots land on a telegraphed ring */
  ring: THREE.Mesh | null;
  target: THREE.Vector3 | null;
  t: number;
  total: number;
  player: boolean;
}

interface Crate {
  mesh: THREE.Group;
  x: number;
  z: number;
  age: number;
}

/**
 * Pirate ships in the waters around the coral isle. They hunt your boat, turn broadside and fire volleys
 * (the splashes are telegraphed — steer out of the rings). Mount a cannon on your boat to fight back:
 * left click while sailing fires a cannonball where the camera looks. A sunk ship leaves a floating crate.
 */
export class PirateShipSystem {
  readonly ships: Ship[] = [];
  private shots: Shot[] = [];
  readonly crates: Crate[] = [];
  private spawnCooldown = 20;
  private cannonCooldown = 0;
  private ballGeo = new THREE.SphereGeometry(0.28, 10, 8);
  private ballMat = new THREE.MeshStandardMaterial({ color: 0x1e1e22, roughness: 0.4, metalness: 0.6 });
  private crateMat = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.9 });

  constructor(private game: Game) {}

  clear() {
    for (const s of this.ships) this.game.scene.remove(s.model.group);
    for (const s of this.shots) {
      this.game.scene.remove(s.mesh);
      if (s.ring) this.game.scene.remove(s.ring);
    }
    for (const c of this.crates) this.game.scene.remove(c.mesh);
    this.ships.length = 0;
    this.shots = [];
    this.crates.length = 0;
    this.spawnCooldown = 20;
  }

  /** Waters the pirates sail: near the coral isle, out at sea. */
  inPirateWaters(x: number, z: number): boolean {
    return Math.hypot(x - CORAL_ISLE.cx, z - CORAL_ISLE.cz) < PIRATE_SHIP.range && Math.hypot(x, z) > PIRATE_SHIP.minFromHome;
  }

  /** Spawn a pirate ship somewhere out of sight, heading for the player (also used by tests). */
  spawnNear(x: number, z: number, dist = 120): boolean {
    const T = this.game.terrain;
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * Math.PI * 2;
      const sx = x + Math.cos(a) * dist;
      const sz = z + Math.sin(a) * dist;
      if (T.heightAt(sx, sz) > -6 || T.heightAt(sx + 8, sz) > -5 || T.heightAt(sx, sz + 8) > -5) continue;
      const M = MAP_REGION;
      if (Math.abs(sx - M.cx) > M.size / 2 - 40 || Math.abs(sz - M.cz) > M.size / 2 - 40) continue;
      const model = buildPirateShip();
      const ship: Ship = { model, x: sx, z: sz, yaw: Math.atan2(x - sx, z - sz), speed: 0, hp: PIRATE_SHIP.hp, reload: 3, sinking: 0, flash: 0, turnSign: Math.random() < 0.5 ? 1 : -1 };
      model.group.position.set(sx, -0.2, sz);
      this.game.scene.add(model.group);
      this.ships.push(ship);
      const c = this.game.state.counters;
      c['pirate:ships_seen'] = (c['pirate:ships_seen'] ?? 0) + 1;
      if (c['pirate:ships_seen'] === 1) this.game.events.emit('banner', { title: '해적선', subtitle: '검은 돛이 다가온다 · 포탄이 떨어질 물결을 피하자', kind: 'boss' });
      else this.game.events.emit('notify', { text: '⚠ 수평선에 검은 돛이 보인다! 해적선이다', kind: 'warn' });
      this.game.audio.play('boss', 0.5);
      return true;
    }
    return false;
  }

  /** Player: fire the boat cannon where the camera looks. */
  fireCannon(): boolean {
    const game = this.game;
    const st = game.state;
    if (!game.boats.onBoard || !st.boatCannon || this.cannonCooldown > 0) return false;
    if (!Inv.remove(st.player.inventory, 'cannonball', 1)) {
      game.events.emit('notify', { text: '대포알이 없습니다 (화로에서 철 주괴 + 화약으로 제작)', kind: 'warn' });
      game.audio.play('deny');
      this.cannonCooldown = 0.6;
      return false;
    }
    this.cannonCooldown = BOAT_CANNON.reload;
    const b = game.boats.group.position;
    let yaw = game.cameraRig.yaw;
    // range assist: a ship near the line of fire sets the elevation (and a little lead)
    let vy = 9;
    let best = 0.35;
    for (const s of this.ships) {
      if (s.sinking > 0) continue;
      const d = Math.hypot(s.x - b.x, s.z - b.z);
      if (d > 95) continue;
      let off = Math.atan2(s.x - b.x, s.z - b.z) - yaw;
      while (off > Math.PI) off -= Math.PI * 2;
      while (off < -Math.PI) off += Math.PI * 2;
      if (Math.abs(off) >= best) continue;
      best = Math.abs(off);
      const t = d / BOAT_CANNON.speed;
      const lx = s.x + Math.sin(s.yaw) * s.speed * t;
      const lz = s.z + Math.cos(s.yaw) * s.speed * t;
      yaw = Math.atan2(lx - b.x, lz - b.z);
      vy = (G * Math.hypot(lx - b.x, lz - b.z)) / BOAT_CANNON.speed / 2;
    }
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const pos = new THREE.Vector3(b.x + dir.x * 2.4, 1.1, b.z + dir.z * 2.4);
    const vel = dir.multiplyScalar(BOAT_CANNON.speed).setY(vy);
    const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
    mesh.position.copy(pos);
    game.scene.add(mesh);
    this.shots.push({ mesh, pos, vel, ring: null, target: null, t: 0, total: 3, player: true });
    game.particles.burst(pos.clone(), 0xd8d0c0, 14, 3, 0.15);
    game.audio.play('slam', 0.6);
    game.cameraRig.shake(0.15);
    const c = st.counters;
    c['cannon:fired'] = (c['cannon:fired'] ?? 0) + 1;
    game.bridge.bump();
    return true;
  }

  get cannonReady(): number {
    return Math.max(0, this.cannonCooldown);
  }

  /** The nearest pirate ship and its distance (HUD warning). */
  nearest(): { ship: Ship; dist: number } | null {
    const p = this.game.player.body.pos;
    let best: { ship: Ship; dist: number } | null = null;
    for (const s of this.ships) {
      if (s.sinking > 0) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (!best || d < best.dist) best = { ship: s, dist: d };
    }
    return best;
  }

  private volley(s: Ship) {
    const game = this.game;
    const B = game.boats;
    const bp = B.group.position;
    const flight = PIRATE_SHIP.warn;
    // aim where the boat will be, with some spread
    const yaw = B.group.rotation.y;
    const lead = B.speed * flight;
    const toBoat = Math.atan2(bp.x - s.x, bp.z - s.z);
    const side = Math.sign(Math.sin(toBoat - s.yaw)) || 1; // which broadside faces the boat
    const muzzles = s.model.muzzles.filter((m) => Math.sign(m.x) === side);
    for (let k = 0; k < PIRATE_SHIP.volley; k++) {
      const tx = bp.x + Math.sin(yaw) * lead + (Math.random() - 0.5) * 7;
      const tz = bp.z + Math.cos(yaw) * lead + (Math.random() - 0.5) * 7;
      const m = muzzles[k % muzzles.length].clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw).add(new THREE.Vector3(s.x, 0, s.z));
      const target = new THREE.Vector3(tx, WORLD.waterLevel, tz);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(PIRATE_SHIP.splash * 2.2, PIRATE_SHIP.splash * 2.2), new THREE.MeshBasicMaterial({ map: ringTexture(), color: 0xffa040, transparent: true, depthWrite: false, opacity: 0.85 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tx, WORLD.waterLevel + 0.06, tz);
      ring.renderOrder = 2;
      game.scene.add(ring);
      const mesh = new THREE.Mesh(this.ballGeo, this.ballMat);
      mesh.position.copy(m);
      game.scene.add(mesh);
      const t = flight + k * 0.12;
      this.shots.push({ mesh, pos: m.clone(), vel: new THREE.Vector3(), ring, target, t: 0, total: t, player: false });
      game.particles.burst(m.clone(), 0xd8d0c0, 10, 3, 0.15);
    }
    game.audio.play('slam', 0.5);
    const c = game.state.counters;
    c['pirate:volleys'] = (c['pirate:volleys'] ?? 0) + 1;
  }

  private hitShip(s: Ship, at: THREE.Vector3) {
    const game = this.game;
    s.hp -= BOAT_CANNON.damage;
    s.flash = 0.3;
    game.particles.burst(at.clone().setY(1.5), 0xffa040, 26, 6, 0.16);
    game.particles.burst(at.clone().setY(1.5), 0x5a4a3a, 14, 4, 0.2);
    game.audio.play('slam', 0.9);
    game.floatText.spawn(at.clone().setY(4), `-${BOAT_CANNON.damage}`, 'crit');
    const c = game.state.counters;
    c['cannon:hits'] = (c['cannon:hits'] ?? 0) + 1;
    if (s.hp <= 0 && s.sinking === 0) {
      s.sinking = 0.001;
      c['pirate:ships_sunk'] = (c['pirate:ships_sunk'] ?? 0) + 1;
      game.events.emit('notify', { text: '해적선이 가라앉는다! 떠오른 상자를 건지자', kind: 'quest' });
      game.gainXp(260, '해적선 격침');
      this.spawnCrate(s.x, s.z);
      this.spawnCooldown = PIRATE_SHIP.respawn;
      game.quests.check();
    }
  }

  private spawnCrate(x: number, z: number) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.1), this.crateMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.15), this.ballMat);
    g.add(box, band);
    g.position.set(x, 0.1, z);
    this.game.scene.add(g);
    this.crates.push({ mesh: g, x, z, age: 0 });
  }

  private collect(c: Crate) {
    const game = this.game;
    const loot: [string, number][] = [
      ['coin', 20 + Math.floor(Math.random() * 21)],
      ['gunpowder', 2 + Math.floor(Math.random() * 3)],
      ['cannonball', 4 + Math.floor(Math.random() * 5)],
    ];
    if (Math.random() < 0.65) loot.push(['map_fragment', 1]);
    if (Math.random() < 0.5) loot.push(['rum', 1]);
    for (const [id, n] of loot) game.giveItem(id, n, 'loot');
    game.audio.play('discover');
    game.particles.rise(new THREE.Vector3(c.x, 0.6, c.z), 0xffd27a, 20, 0.8);
    const k = game.state.counters;
    k['pirate:crates'] = (k['pirate:crates'] ?? 0) + 1;
    game.events.emit('notify', { text: '해적선의 짐 상자를 건졌다!', kind: 'item' });
    game.quests.check();
  }

  update(dt: number) {
    const game = this.game;
    if (game.inDungeon) return;
    const T = game.terrain;
    const B = game.boats;
    const pp = game.player.body.pos;
    this.cannonCooldown = Math.max(0, this.cannonCooldown - dt);
    // spawning: you sail the pirate waters
    const bp = B.group.position;
    if (B.onBoard && this.ships.length === 0 && this.inPirateWaters(bp.x, bp.z) && T.heightAt(bp.x, bp.z) < -3) {
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0) {
        this.spawnCooldown = 30;
        this.spawnNear(bp.x, bp.z);
      }
    }
    for (let i = this.ships.length - 1; i >= 0; i--) {
      const s = this.ships[i];
      const g = s.model.group;
      if (s.sinking > 0) {
        s.sinking += dt;
        g.position.y = -0.2 - s.sinking * 1.2;
        g.rotation.set(s.sinking * 0.08, s.yaw, s.sinking * 0.12);
        if (s.sinking > 7) {
          game.scene.remove(g);
          this.ships.splice(i, 1);
        }
        continue;
      }
      const dx = bp.x - s.x;
      const dz = bp.z - s.z;
      const dist = Math.hypot(dx, dz);
      const playerDist = Math.hypot(pp.x - s.x, pp.z - s.z);
      // lose interest once you are far away or ashore for long
      if (playerDist > 300 || (!B.onBoard && playerDist > 160)) {
        game.scene.remove(g);
        this.ships.splice(i, 1);
        continue;
      }
      const toBoat = Math.atan2(dx, dz);
      let want: number;
      if (!B.onBoard || dist > 55) want = toBoat;
      else want = toBoat + (Math.PI / 2) * s.turnSign; // turn broadside and circle
      // keep off the shallows: steer away from land ahead
      const ax = s.x + Math.sin(s.yaw) * 16;
      const az = s.z + Math.cos(s.yaw) * 16;
      if (T.heightAt(ax, az) > -3.5) {
        want = s.yaw + 1.2 * s.turnSign;
      }
      let dy = want - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += Math.max(-0.45 * dt, Math.min(0.45 * dt, dy));
      const target = dist < 22 && B.onBoard ? PIRATE_SHIP.speed * 0.5 : PIRATE_SHIP.speed;
      s.speed += (target - s.speed) * Math.min(1, dt * 0.5);
      const nx = s.x + Math.sin(s.yaw) * s.speed * dt;
      const nz = s.z + Math.cos(s.yaw) * s.speed * dt;
      if (T.heightAt(nx, nz) < -3.2) {
        s.x = nx;
        s.z = nz;
      } else {
        s.speed *= 0.5;
        s.turnSign *= -1;
      }
      g.position.set(s.x, -0.2 + Math.sin(game.state.playTime * 1.1 + i) * 0.1, s.z);
      g.rotation.set(Math.sin(game.state.playTime * 0.8) * 0.02, s.yaw, Math.sin(game.state.playTime * 1.0) * 0.035);
      s.flash = Math.max(0, s.flash - dt);
      // broadside volleys at your boat
      s.reload -= dt;
      if (B.onBoard && dist < 60 && s.reload <= 0) {
        const off = Math.abs(Math.cos(toBoat - s.yaw)); // 0 = boat exactly abeam
        if (off < 0.6) {
          s.reload = PIRATE_SHIP.reload;
          this.volley(s);
        }
      }
    }
    // cannonballs
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.t += dt;
      if (sh.player) {
        sh.vel.y -= G * dt;
        sh.pos.addScaledVector(sh.vel, dt);
        sh.mesh.position.copy(sh.pos);
        let done = false;
        for (const s of this.ships) {
          if (s.sinking > 0 || sh.pos.y > 6) continue;
          // distance from the ball to the ship's keel line
          const fx = Math.sin(s.yaw);
          const fz = Math.cos(s.yaw);
          const rx = sh.pos.x - s.x;
          const rz = sh.pos.z - s.z;
          const along = Math.max(-SHIP_HALF, Math.min(SHIP_HALF, rx * fx + rz * fz));
          if (Math.hypot(rx - fx * along, rz - fz * along) < SHIP_R) {
            this.hitShip(s, sh.pos);
            done = true;
            break;
          }
        }
        if (!done && sh.pos.y <= WORLD.waterLevel) {
          game.particles.burst(sh.pos.clone().setY(0.3), 0xcfeeff, 16, 4, 0.12);
          done = true;
        }
        if (done || sh.t > sh.total) {
          game.scene.remove(sh.mesh);
          this.shots.splice(i, 1);
        }
        continue;
      }
      // pirate shot: an arc from the muzzle onto the ring
      const k = Math.min(1, sh.t / sh.total);
      const from = sh.pos;
      const to = sh.target!;
      sh.mesh.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * 9, from.z + (to.z - from.z) * k);
      (sh.ring!.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.35 * Math.sin(sh.t * 18);
      if (k >= 1) {
        game.particles.burst(to.clone().setY(0.4), 0xcfeeff, 24, 5, 0.12);
        const c = game.state.counters;
        if (B.onBoard && Math.hypot(bp.x - to.x, bp.z - to.z) < PIRATE_SHIP.splash) {
          c['pirate:hits'] = (c['pirate:hits'] ?? 0) + 1;
          game.damagePlayer(PIRATE_SHIP.shotDamage, to.clone(), { knock: 0, unblockable: true });
          game.cameraRig.shake(0.35);
        } else c['pirate:dodged'] = (c['pirate:dodged'] ?? 0) + 1;
        game.audio.play('slam', 0.4);
        game.scene.remove(sh.mesh);
        game.scene.remove(sh.ring!);
        this.shots.splice(i, 1);
      }
    }
    // floating crates: sail over them to haul them in
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      c.age += dt;
      c.mesh.position.y = 0.05 + Math.sin(c.age * 2) * 0.08;
      c.mesh.rotation.y += dt * 0.3;
      const near = B.onBoard ? Math.hypot(bp.x - c.x, bp.z - c.z) < 5 : Math.hypot(pp.x - c.x, pp.z - c.z) < 2.5;
      if (near) {
        this.collect(c);
        game.scene.remove(c.mesh);
        this.crates.splice(i, 1);
      } else if (c.age > 400) {
        game.scene.remove(c.mesh);
        this.crates.splice(i, 1);
      }
    }
  }
}
