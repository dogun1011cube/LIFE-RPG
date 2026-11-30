import * as THREE from 'three';
import { DIG, TREASURES, TREASURE_BY_ID, type TreasureDef } from '../data/treasures';
import { ITEMS } from '../data/items';
import type { Game } from '../Game';

/**
 * Treasure maps: three map fragments make a map; reading it marks the next buried treasure with an X
 * (on the map and on the ground). Stand on the X with a shovel and press E to dig it up.
 */
export class TreasureSystem {
  private marker = new THREE.Group();
  private dig: { t: number; x: number; z: number } | null = null;

  constructor(private game: Game) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xc8281e, transparent: true, opacity: 0.85, depthWrite: false });
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.45), mat);
      bar.rotation.set(-Math.PI / 2, 0, r);
      this.marker.add(bar);
    }
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a7050, roughness: 1 }));
    mound.scale.y = 0.35;
    this.marker.add(mound);
    this.marker.visible = false;
    game.scene.add(this.marker);
  }

  private get st() {
    const s = this.game.state;
    if (!s.treasure) s.treasure = { active: null, dug: [] };
    return s.treasure;
  }

  get active(): TreasureDef | null {
    const id = this.st.active;
    return id ? TREASURE_BY_ID[id] ?? null : null;
  }

  get digging(): number {
    return this.dig ? this.dig.t : 0;
  }

  /** Called after loading a save. */
  refresh() {
    this.dig = null;
    const t = this.active;
    this.marker.visible = !!t;
    if (t) this.marker.position.set(t.x, this.game.terrain.heightAt(t.x, t.z) + 0.06, t.z);
  }

  /** Read a treasure map: mark the next treasure. Returns false (map kept) if there is nothing to mark. */
  readMap(): boolean {
    const game = this.game;
    const st = this.st;
    if (st.active) {
      const t = TREASURE_BY_ID[st.active];
      game.events.emit('notify', { text: `이미 따라가는 보물 지도가 있다: ${t.hint}`, kind: 'warn' });
      return false;
    }
    const next = TREASURES.find((t) => !st.dug.includes(t.id));
    if (!next) {
      game.events.emit('notify', { text: '더 이상 묻힌 보물이 없다. 붉은 수염의 보물을 모두 찾았다!', kind: 'info' });
      return false;
    }
    st.active = next.id;
    this.refresh();
    game.events.emit('banner', { title: '보물 지도', subtitle: `${next.hint} · 지도에 X로 표시됨`, kind: 'region' });
    game.audio.play('discover');
    return true;
  }

  /** Interaction prompt near the X. */
  promptAt(p: THREE.Vector3): { label: string; run: () => void; dist: number } | null {
    const t = this.active;
    if (!t || this.game.inDungeon) return null;
    const d = Math.hypot(p.x - t.x, p.z - t.z);
    if (d > DIG.radius) return null;
    const shovel = this.game.state.player.inventory.some((s) => s && ITEMS[s.id]?.shovel);
    if (this.dig) return { label: '보물을 파는 중…', run: () => {}, dist: d };
    return shovel ? { label: '보물 파기', run: () => this.startDig(), dist: d } : { label: '여기 무언가 묻혀 있다 (삽 필요)', run: () => this.startDig(), dist: d };
  }

  startDig() {
    const game = this.game;
    if (this.dig || !this.active) return;
    if (!game.state.player.inventory.some((s) => s && ITEMS[s.id]?.shovel)) {
      game.audio.play('deny');
      game.events.emit('notify', { text: '삽이 필요합니다 (작업대: 철 주괴 2 + 목재 3)', kind: 'warn' });
      return;
    }
    const p = game.player.body.pos;
    this.dig = { t: DIG.time, x: p.x, z: p.z };
    game.events.emit('notify', { text: '삽으로 땅을 판다… (움직이면 멈춘다)', kind: 'info' });
  }

  update(dt: number) {
    const d = this.dig;
    if (!d) return;
    const game = this.game;
    const p = game.player.body.pos;
    if (game.player.dead || Math.hypot(p.x - d.x, p.z - d.z) > 1.2) {
      this.dig = null;
      game.events.emit('notify', { text: '파던 것을 멈췄다', kind: 'info' });
      return;
    }
    d.t -= dt;
    if (Math.random() < dt * 6) {
      game.particles.burst(new THREE.Vector3(d.x, game.terrain.heightAt(d.x, d.z) + 0.3, d.z), 0x8a7050, 6, 2.5, 0.1);
      game.audio.play('pick', 0.35);
    }
    if (d.t > 0) return;
    this.dig = null;
    const t = this.active;
    if (!t) return;
    const st = this.st;
    st.dug.push(t.id);
    st.active = null;
    this.refresh();
    for (const it of t.loot) game.giveItem(it.item, it.qty, 'loot');
    const at = new THREE.Vector3(t.x, game.terrain.heightAt(t.x, t.z) + 0.5, t.z);
    game.particles.rise(at, 0xffd27a, 36, 1.2);
    game.audio.play('discover');
    const c = game.state.counters;
    c['treasure:dug'] = (c['treasure:dug'] ?? 0) + 1;
    game.gainXp(180, '보물 발굴');
    game.events.emit('banner', { title: '보물을 찾았다!', subtitle: `${st.dug.length}/${TREASURES.length} · 붉은 수염의 보물`, kind: 'region' });
    game.quests.check();
    game.requestAutosave();
  }
}
