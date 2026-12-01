import * as THREE from 'three';
import { DAY } from '../config';
import { COVE, COVE_CAPTAIN, COVE_GARRISON, COVE_RESPAWN_HOURS } from '../data/pirates';
import type { Enemy } from '../entities/Enemies';
import type { Game } from '../Game';

const NEAR = 80; // garrison turns up when you come this close to the cove

/**
 * Red Beard's hideout on the coral isle: a garrison of pirates guards the palisade (back the next day once
 * cleared); the captain himself steps out when you get inside. His fall unlocks his chest and pleases the
 * Seawind merchants.
 */
export class PirateCoveSystem {
  private garrison: Enemy[] = [];
  private captain: Enemy | null = null;
  private knownKills = -1;

  constructor(private game: Game) {}

  get captainDefeated(): boolean {
    return (this.game.state.counters['kill:pirate_captain'] ?? 0) > 0;
  }

  /** Garrison members still standing. */
  get guardsAlive(): number {
    return this.garrison.filter((e) => !e.removed && e.state !== 'dead').length;
  }

  clear() {
    this.garrison = [];
    this.captain = null;
    this.knownKills = -1;
  }

  private spawnGarrison() {
    const game = this.game;
    this.garrison = [];
    for (const g of COVE_GARRISON) {
      const e = game.enemies.spawn(g.enemy, COVE.x + g.dx, COVE.z + g.dz);
      e.home.set(COVE.x + g.dx, e.body.pos.y, COVE.z + g.dz);
      e.yaw = Math.PI; // facing the gate (north)
      this.garrison.push(e);
    }
    game.state.counters['cove:garrisons'] = (game.state.counters['cove:garrisons'] ?? 0) + 1;
  }

  private spawnCaptain() {
    const game = this.game;
    const x = COVE.x + COVE_CAPTAIN.dx;
    const z = COVE.z + COVE_CAPTAIN.dz;
    const e = game.enemies.spawn('pirate_captain', x, z);
    e.home.set(x, e.body.pos.y, z);
    e.aggro = true;
    e.setState('chase');
    e.cooldown = 1.5;
    this.captain = e;
    game.audio.play('boss');
    game.events.emit('banner', { title: e.def.name, subtitle: e.def.bossTitle ?? '', kind: 'boss' });
    game.particles.burst(e.body.pos.clone().setY(e.body.pos.y + 1.5), 0xb83a1a, 30, 6, 0.15);
    game.cameraRig.shake(0.5);
  }

  update() {
    const game = this.game;
    const st = game.state;
    if (game.inDungeon) return;
    // the captain falls: his chest unlocks and the merchants rejoice
    const kills = st.counters['kill:pirate_captain'] ?? 0;
    if (this.knownKills >= 0 && kills > this.knownKills) {
      st.faction.rep += 150;
      game.events.emit('banner', { title: '붉은 수염이 쓰러졌다', subtitle: '선장의 상자가 열린다 · 해풍 상단이 크게 기뻐한다 (평판 +150)', kind: 'region' });
      game.quests.check();
      game.requestAutosave();
    }
    this.knownKills = kills;

    const p = game.player.body.pos;
    const d = Math.hypot(p.x - COVE.x, p.z - COVE.z);
    // garrison: present while you are near, unless cleared recently
    this.garrison = this.garrison.filter((e) => !e.removed);
    const cleared = st.counters['cove:clearedAt'];
    const respawnAfter = (COVE_RESPAWN_HOURS / 24) * DAY.lengthSec;
    if (d < NEAR && this.garrison.length === 0 && (cleared === undefined || st.playTime - cleared > respawnAfter)) {
      if (cleared !== undefined) delete st.counters['cove:clearedAt'];
      this.spawnGarrison();
    }
    if (this.garrison.length > 0 && this.guardsAlive === 0) {
      st.counters['cove:clearedAt'] = st.playTime;
      st.counters['cove:cleared'] = (st.counters['cove:cleared'] ?? 0) + 1;
      game.events.emit('notify', { text: '해적 소굴의 보초를 모두 쓰러뜨렸다! (하루 뒤 다시 모인다)', kind: 'quest' });
      this.garrison = [];
      game.quests.check();
    }
    // the captain steps out when you are inside the palisade
    if (this.captain && (this.captain.removed || this.captain.state === 'dead')) this.captain = null;
    if (!this.captainDefeated && !this.captain && !game.enemies.boss && d < COVE_CAPTAIN.triggerR && !game.player.dead) this.spawnCaptain();
  }

  /** Where the cove is (for UI hints). */
  get position(): THREE.Vector3 {
    return new THREE.Vector3(COVE.x, 0, COVE.z);
  }
}
