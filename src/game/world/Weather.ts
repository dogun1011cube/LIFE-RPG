import * as THREE from 'three';
import { ringTexture } from './textures';
import type { Game } from '../Game';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';

export const WEATHER_INFO: Record<WeatherKind, { name: string; icon: string; desc: string }> = {
  clear: { name: '맑음', icon: '☀', desc: '' },
  cloudy: { name: '흐림', icon: '☁', desc: '' },
  rain: { name: '비', icon: '🌧', desc: '농작물이 빨리 자람 · 밖에 있으면 젖음 · 불의 생물이 약해짐' },
  storm: { name: '폭풍우', icon: '⛈', desc: '벼락 주의(실내는 안전) · 배가 느려짐 · 농작물 성장 빠름' },
  fog: { name: '안개', icon: '🌫', desc: '시야가 좁아짐 · 괴물이 늦게 알아챔' },
};

/** On the ember isle the same weather shows up as volcanic ash, smoke and eruptions. */
export const WEATHER_INFO_EMBER: Record<WeatherKind, { name: string; icon: string; desc: string }> = {
  clear: { name: '맑음', icon: '☀', desc: '' },
  cloudy: { name: '흐림', icon: '☁', desc: '' },
  rain: { name: '화산재', icon: '🌑', desc: '재가 내려 시야가 흐려짐 · 젖지는 않음' },
  storm: { name: '화산 분출', icon: '🌋', desc: '용암탄이 떨어짐(불 피해, 화염 저항으로 반감) · 지붕 아래는 안전' },
  fog: { name: '화산 연기', icon: '🌫', desc: '시야가 좁아짐 · 괴물이 늦게 알아챔' },
};

/** On the frost isle: snow, blizzards and freezing fog. */
export const WEATHER_INFO_FROST: Record<WeatherKind, { name: string; icon: string; desc: string }> = {
  clear: { name: '맑음', icon: '☀', desc: '맑아도 춥다 · 불 곁이나 실내에서 몸을 녹이자' },
  cloudy: { name: '흐림', icon: '☁', desc: '' },
  rain: { name: '눈', icon: '🌨', desc: '체온이 더 빨리 떨어짐' },
  storm: { name: '눈보라', icon: '❄', desc: '체온이 매우 빨리 떨어짐 · 시야가 거의 없음 · 피신하자' },
  fog: { name: '얼음 안개', icon: '🌫', desc: '시야가 좁아짐 · 괴물이 늦게 알아챔' },
};

/** On the coral isle: warm tropical showers, tropical storms and sea fog. */
export const WEATHER_INFO_CORAL: Record<WeatherKind, { name: string; icon: string; desc: string }> = {
  clear: { name: '맑음', icon: '☀', desc: '' },
  cloudy: { name: '흐림', icon: '☁', desc: '' },
  rain: { name: '열대 소나기', icon: '🌦', desc: '세차지만 금방 그친다 · 밖에 있으면 젖음' },
  storm: { name: '열대 폭풍', icon: '🌀', desc: '벼락 주의 · 거센 파도로 배가 느려짐' },
  fog: { name: '바다 안개', icon: '🌫', desc: '시야가 좁아짐 · 괴물이 늦게 알아챔' },
};

export type WeatherIsland = 'home' | 'ember' | 'frost' | 'coral';
export const WEATHER_ISLANDS: WeatherIsland[] = ['home', 'ember', 'frost', 'coral'];
const INFO_BY_ISLAND: Record<WeatherIsland, Record<WeatherKind, { name: string; icon: string; desc: string }>> = {
  home: WEATHER_INFO,
  ember: WEATHER_INFO_EMBER,
  frost: WEATHER_INFO_FROST,
  coral: WEATHER_INFO_CORAL,
};
export const ISLAND_NAME: Record<WeatherIsland, string> = { home: '고향 섬', ember: '잿불 섬', frost: '서리 섬', coral: '산호 섬' };

/** Each island leans towards its own weather (multipliers on the transition weights) ... */
const BIAS: Record<WeatherIsland, Partial<Record<WeatherKind, number>>> = {
  home: {},
  ember: { fog: 1.4, rain: 1.2 },
  frost: { rain: 1.5, storm: 1.25, clear: 0.8 },
  coral: { rain: 1.7, fog: 0.5, clear: 1.2 },
};
/** ... and some weather passes quicker there (tropical showers). */
const DURATION: Record<WeatherIsland, Partial<Record<WeatherKind, number>>> = {
  home: {},
  ember: {},
  frost: { storm: 1.2 },
  coral: { rain: 0.45, storm: 0.7 },
};

interface IslandWeather {
  kind: WeatherKind;
  /** seconds until the next change */
  timer: number;
}

/** Markov transitions between weather kinds. */
const NEXT: Record<WeatherKind, [WeatherKind, number][]> = {
  clear: [['clear', 0.5], ['cloudy', 0.3], ['rain', 0.1], ['fog', 0.1]],
  cloudy: [['clear', 0.3], ['cloudy', 0.2], ['rain', 0.33], ['storm', 0.12], ['fog', 0.05]],
  rain: [['cloudy', 0.4], ['rain', 0.28], ['storm', 0.17], ['clear', 0.15]],
  storm: [['rain', 0.6], ['cloudy', 0.4]],
  fog: [['clear', 0.5], ['cloudy', 0.5]],
};

const TARGET: Record<WeatherKind, { overcast: number; rain: number; fog: number }> = {
  clear: { overcast: 0, rain: 0, fog: 0 },
  cloudy: { overcast: 0.55, rain: 0, fog: 0.1 },
  rain: { overcast: 0.8, rain: 0.7, fog: 0.3 },
  storm: { overcast: 1, rain: 1, fog: 0.4 },
  fog: { overcast: 0.35, rain: 0, fog: 1 },
};

const RAIN_COUNT = 1400;
const RAIN_BOX = { w: 44, h: 26 };

interface Strike {
  x: number;
  z: number;
  y: number;
  t: number;
  ring: THREE.Mesh;
  /** eruptions throw lava bombs instead of lightning */
  bomb?: THREE.Mesh;
}

const bombGeo = new THREE.IcosahedronGeometry(0.55, 0);
const strikeRingGeo = new THREE.PlaneGeometry(5, 5);
const bombMat = new THREE.MeshStandardMaterial({ color: 0xff6a1a, emissive: 0xff4a0a, emissiveIntensity: 2, roughness: 0.6 });

/**
 * Weather: clear / cloudy / rain / storm / fog. Every island has its own weather that changes every few
 * in-game hours; you see (and feel) the weather of the island you are on, or of the nearest one at sea.
 * Drives the sky and fog (through Environment), rain streaks around the camera, lightning in storms,
 * and gameplay effects (crops, wet, fog stealth, lightning damage, boat speed, cold).
 */
export class WeatherSystem {
  readonly islands: Record<WeatherIsland, IslandWeather> = {
    home: { kind: 'clear', timer: 150 },
    ember: { kind: 'clear', timer: 210 },
    frost: { kind: 'cloudy', timer: 120 },
    coral: { kind: 'clear', timer: 180 },
  };
  overcast = 0;
  rain = 0;
  fog = 0;
  flash = 0;
  private rainLines: THREE.LineSegments;
  private rainPos: Float32Array;
  private rainMat: THREE.LineBasicMaterial;
  private strikeTimer = 8;
  private strikes: Strike[] = [];
  private thunder: { t: number; vol: number }[] = [];
  private bolt: THREE.Mesh;
  private boltT = 0;
  /** streak length: long rain lines, short ash flakes */
  private dropLen = 0.7;
  private lastLocal: WeatherIsland | null = null;

  constructor(private game: Game) {
    this.rainPos = new Float32Array(RAIN_COUNT * 6);
    for (let i = 0; i < RAIN_COUNT; i++) this.seedDrop(i, Math.random() * RAIN_BOX.h);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: 0xaab8cc, transparent: true, opacity: 0, depthWrite: false });
    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    game.scene.add(this.rainLines);
    this.bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 60, 5, 6, true), new THREE.MeshBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0.9, toneMapped: false }));
    this.bolt.visible = false;
    game.scene.add(this.bolt);
  }

  /** Which island's weather the player sees: the island underfoot, or the nearest one at sea. */
  get local(): WeatherIsland {
    const game = this.game;
    // underground: the island whose dungeon you are in
    const p = game.inDungeon && game.activeDungeon ? game.dungeonExterior() : game.player?.body.pos;
    if (!p) return 'home';
    const T = game.terrain;
    const id = T.islandId(p.x, p.z);
    if (id) return id;
    let best: WeatherIsland = 'home';
    let bd = Infinity;
    for (const isl of T.islands) {
      const d = Math.hypot(p.x - isl.cx, p.z - isl.cz) - isl.half;
      if (d < bd) {
        bd = d;
        best = isl.style as WeatherIsland;
      }
    }
    return best;
  }

  /** The weather where the player is. */
  get kind(): WeatherKind {
    return this.islands[this.local].kind;
  }

  /** Seconds until the local weather changes. */
  get timer(): number {
    return this.islands[this.local].timer;
  }

  kindAt(island: WeatherIsland): WeatherKind {
    return this.islands[island].kind;
  }

  get raining(): boolean {
    return this.kind === 'rain' || this.kind === 'storm';
  }

  /** Rain over the home island (villagers go indoors, fields get watered). */
  get homeRaining(): boolean {
    const k = this.islands.home.kind;
    return k === 'rain' || k === 'storm';
  }

  /** How much harder the cold bites (the frost isle's own weather). */
  get coldMult(): number {
    const k = this.islands.frost.kind;
    return k === 'storm' ? 2.6 : k === 'rain' ? 1.4 : 1;
  }

  /** Rain that actually soaks you (ash on the ember isle and snow on the frost isle do not). */
  get wetNow(): boolean {
    const l = this.local;
    return this.raining && (l === 'home' || l === 'coral');
  }

  info() {
    return INFO_BY_ISLAND[this.local][this.kind];
  }

  /** What an island's own weather looks like there (sea chart). */
  infoAt(island: WeatherIsland) {
    return INFO_BY_ISLAND[island][this.islands[island].kind];
  }

  /** Crop growth multiplier (rain waters the fields at home). */
  get growthMult(): number {
    return this.homeRaining ? 1.5 : 1;
  }

  /** Enemy aggro range multiplier (fog hides you). */
  get aggroMult(): number {
    return 1 - this.fog * 0.4;
  }

  /** Boat speed multiplier. */
  get sailMult(): number {
    return this.kind === 'storm' ? 0.75 : 1;
  }

  serialize() {
    const islands = {} as Record<WeatherIsland, IslandWeather>;
    for (const k of WEATHER_ISLANDS) islands[k] = { kind: this.islands[k].kind, timer: Math.round(this.islands[k].timer) };
    // kind / timer kept for older builds (the home island)
    return { kind: islands.home.kind, timer: islands.home.timer, islands };
  }

  load(w: { kind?: WeatherKind; timer?: number; islands?: Partial<Record<WeatherIsland, IslandWeather>> } | undefined) {
    const valid = (k: WeatherKind | undefined): WeatherKind => (k && TARGET[k] ? k : 'clear');
    const old = { kind: valid(w?.kind), timer: w?.timer ?? 150 };
    WEATHER_ISLANDS.forEach((k, i) => {
      const saved = w?.islands?.[k];
      // saves from before per-island weather: every island starts from the old weather, staggered so they drift apart
      this.islands[k] = saved ? { kind: valid(saved.kind), timer: saved.timer ?? 150 } : { kind: old.kind, timer: old.timer + i * 45 };
    });
    const t = TARGET[this.kind];
    this.overcast = t.overcast;
    this.rain = t.rain;
    this.fog = t.fog;
    this.lastLocal = null;
    for (const s of this.strikes) {
      this.game.scene.remove(s.ring);
      (s.ring.material as THREE.Material).dispose();
      if (s.bomb) this.game.scene.remove(s.bomb);
    }
    this.strikes = [];
  }

  /** Force a weather (debug / tests): on one island, or everywhere. */
  set(kind: WeatherKind, duration = 240, island?: WeatherIsland) {
    const l = this.local;
    for (const k of island ? [island] : WEATHER_ISLANDS) {
      if (k === l && kind !== this.islands[k].kind) this.announce(kind, k);
      this.islands[k].kind = kind;
      this.islands[k].timer = duration;
    }
  }

  private announce(kind: WeatherKind, island: WeatherIsland, arrival = false) {
    const info = INFO_BY_ISLAND[island][kind];
    const where = arrival ? `${ISLAND_NAME[island]}의 날씨: ` : '날씨: ';
    if (kind === 'clear' || kind === 'cloudy') this.game.events.emit('notify', { text: `${where}${info.icon} ${info.name}`, kind: 'info' });
    else this.game.events.emit('notify', { text: `${where}${info.icon} ${info.name} — ${info.desc}`, kind: 'info' });
  }

  private pickNext(island: WeatherIsland): WeatherKind {
    const h = this.game.env.hours;
    const bias = BIAS[island];
    const opts = NEXT[this.islands[island].kind].map(([k, w]) => [k, w * (bias[k] ?? 1) * (k === 'fog' && h > 4 && h < 9 ? 3 : 1)] as [WeatherKind, number]);
    const total = opts.reduce((a, o) => a + o[1], 0);
    let r = Math.random() * total;
    for (const [k, w] of opts) {
      r -= w;
      if (r <= 0) return k;
    }
    return opts[0][0];
  }

  private seedDrop(i: number, y: number) {
    const k = i * 6;
    const x = (Math.random() - 0.5) * RAIN_BOX.w;
    const z = (Math.random() - 0.5) * RAIN_BOX.w;
    this.rainPos[k] = x;
    this.rainPos[k + 1] = y;
    this.rainPos[k + 2] = z;
    this.rainPos[k + 3] = x + 0.05;
    this.rainPos[k + 4] = y - this.dropLen;
    this.rainPos[k + 5] = z + 0.05;
  }

  update(dt: number) {
    const game = this.game;
    const indoorsWorld = game.inDungeon;
    const local = this.local;
    for (const k of WEATHER_ISLANDS) {
      const w = this.islands[k];
      w.timer -= dt;
      if (w.timer > 0) continue;
      const next = this.pickNext(k);
      if (next !== w.kind && k === local && !indoorsWorld) this.announce(next, k);
      w.kind = next;
      w.timer = (110 + Math.random() * 140) * (DURATION[k][next] ?? 1);
    }
    // stepping onto another island: tell what the sky is doing there
    if (this.lastLocal !== null && local !== this.lastLocal && !indoorsWorld && game.terrain.islandId(game.player.body.pos.x, game.player.body.pos.z)) {
      const k = this.islands[local].kind;
      if (k !== this.islands[this.lastLocal].kind) this.announce(k, local, true);
    }
    if (game.terrain.islandId(game.player.body.pos.x, game.player.body.pos.z) || this.lastLocal === null) this.lastLocal = local;
    // ease towards the target look
    const t = TARGET[this.kind];
    const k = Math.min(1, dt * 0.25);
    this.overcast += (t.overcast - this.overcast) * k;
    this.rain += (t.rain - this.rain) * k;
    this.fog += (t.fog - this.fog) * k;
    this.flash = Math.max(0, this.flash - dt * 3);
    const env = game.env;
    const ember = local === 'ember';
    const frost = local === 'frost';
    env.overcast = indoorsWorld ? 0 : this.overcast;
    env.ashTint = ember ? 1 : 0;
    env.frostTint = frost ? 1 : 0;
    env.weatherFog = indoorsWorld ? 0 : Math.max(this.fog, this.rain * 0.35) + (frost && this.kind === 'storm' ? 0.65 : 0); // a blizzard swallows the horizon
    env.flash = this.flash;

    // rain streaks follow the camera
    const cam = game.camera.position;
    const show = this.rain > 0.05 && !indoorsWorld;
    this.rainLines.visible = show;
    const wantLen = ember || frost ? 0.14 : 0.7;
    if (wantLen !== this.dropLen) {
      this.dropLen = wantLen;
      for (let i = 0; i < RAIN_COUNT; i++) this.seedDrop(i, Math.random() * RAIN_BOX.h);
    }
    if (show) {
      // ash drifts down slowly and grey; rain falls fast and blue-white
      this.rainMat.color.setHex(ember ? 0x8a807a : frost ? 0xffffff : 0xaab8cc);
      this.rainMat.opacity = ember || frost ? 0.32 + this.rain * 0.35 : 0.18 + this.rain * 0.32;
      this.rainLines.position.set(cam.x, cam.y - RAIN_BOX.h * 0.45, cam.z);
      const fall = (ember ? 2.5 + this.rain * 2 : frost ? 3 + this.rain * 3 : 18 + this.rain * 8) * dt;
      const wind = (this.kind === 'storm' ? (frost ? 11 : 4) : 1.2) * dt * (ember ? 0.5 : 1);
      const n = Math.floor(RAIN_COUNT * Math.min(1, this.rain * 1.2));
      const p = this.rainPos;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const j = i * 6;
        if (i >= n) {
          p[j + 1] = p[j + 4] = -999;
          continue;
        }
        p[j + 1] -= fall;
        p[j + 4] -= fall;
        p[j] += wind;
        p[j + 3] += wind;
        if (p[j + 4] < 0 || p[j + 1] < -900) this.seedDrop(i, RAIN_BOX.h);
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    game.audio.setRain(indoorsWorld || ember || frost ? 0 : this.rain);

    // lightning (eruptions on the ember isle; none in a blizzard)
    if (this.kind === 'storm' && !indoorsWorld && !frost) {
      this.strikeTimer -= dt;
      if (this.strikeTimer <= 0) {
        this.strikeTimer = ember ? 3 + Math.random() * 4 : 6 + Math.random() * 9;
        if (ember) this.eruption();
        else this.lightning();
      }
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t -= dt;
      (s.ring.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * Math.sin(s.t * 20);
      if (s.bomb) {
        // the lava bomb falls along an arc onto the ring
        const k = 1 - Math.max(0, s.t) / 1.5;
        s.bomb.position.set(s.x + (1 - k) * 10, s.y + (1 - k * k) * 34, s.z + (1 - k) * 6);
      }
      if (s.t <= 0) {
        if (s.bomb) {
          game.scene.remove(s.bomb);
          this.lavaHit(s);
        } else this.hit(s);
        game.scene.remove(s.ring);
        (s.ring.material as THREE.Material).dispose();
        this.strikes.splice(i, 1);
      }
    }
    for (let i = this.thunder.length - 1; i >= 0; i--) {
      this.thunder[i].t -= dt;
      if (this.thunder[i].t <= 0) {
        game.audio.play('thunder', this.thunder[i].vol);
        this.thunder.splice(i, 1);
      }
    }
    if (this.boltT > 0) {
      this.boltT -= dt;
      this.bolt.visible = this.boltT > 0;
    }
  }

  /** A flash in the sky; sometimes a telegraphed strike near the player. */
  private lightning() {
    const game = this.game;
    this.flash = 1;
    const pp = game.player.body.pos;
    const near = Math.random() < 0.45;
    const a = Math.random() * Math.PI * 2;
    const d = near ? 4 + Math.random() * 14 : 40 + Math.random() * 80;
    const x = pp.x + Math.cos(a) * d;
    const z = pp.z + Math.sin(a) * d;
    if (near && game.terrain.heightAt(x, z) > 0) {
      const y = game.terrain.heightAt(x, z) + 0.08;
      const ring = new THREE.Mesh(strikeRingGeo, new THREE.MeshBasicMaterial({ map: ringTexture(), color: 0xcfe0ff, transparent: true, depthWrite: false, opacity: 0.8, toneMapped: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, y, z);
      ring.renderOrder = 2;
      game.scene.add(ring);
      this.strikes.push({ x, z, y, t: 1.3, ring });
    } else this.thunder.push({ t: 0.6 + Math.random() * 1.6, vol: 0.5 });
  }

  /** Volcanic eruption: a lava bomb lands near the player after a telegraph. */
  private eruption() {
    const game = this.game;
    this.flash = 0.35;
    const pp = game.player.body.pos;
    const near = Math.random() < 0.6;
    const a = Math.random() * Math.PI * 2;
    const d = near ? 3 + Math.random() * 12 : 25 + Math.random() * 40;
    const x = pp.x + Math.cos(a) * d;
    const z = pp.z + Math.sin(a) * d;
    if (game.terrain.heightAt(x, z) < 0) return;
    const y = game.terrain.heightAt(x, z) + 0.08;
    const ring = new THREE.Mesh(strikeRingGeo, new THREE.MeshBasicMaterial({ map: ringTexture(), color: 0xff7a3a, transparent: true, depthWrite: false, opacity: 0.8, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y, z);
    ring.renderOrder = 2;
    game.scene.add(ring);
    const bomb = new THREE.Mesh(bombGeo, bombMat);
    game.scene.add(bomb);
    this.strikes.push({ x, z, y, t: 1.5, ring, bomb });
    if (Math.random() < 0.3) game.audio.play('slam', 0.3);
  }

  private lavaHit(s: Strike) {
    const game = this.game;
    game.audio.play('slam', 0.8);
    game.particles.burst(new THREE.Vector3(s.x, s.y + 0.5, s.z), 0xff6a1a, 30, 6, 0.14);
    game.particles.burst(new THREE.Vector3(s.x, s.y + 0.3, s.z), 0x3a302c, 16, 4, 0.2);
    game.cameraRig.shake(0.25);
    const c = game.state.counters;
    c['eruption:bombs'] = (c['eruption:bombs'] ?? 0) + 1;
    const pp = game.player.body.pos;
    if (!game.shelter.indoors && Math.hypot(pp.x - s.x, pp.z - s.z) < 2.6 && Math.abs(pp.y - s.y) < 3) {
      game.damagePlayer(28, new THREE.Vector3(s.x, s.y, s.z), { knock: 5, unblockable: true, fire: true });
    }
  }

  private hit(s: Strike) {
    const game = this.game;
    this.flash = 1.2;
    this.bolt.position.set(s.x, s.y + 30, s.z);
    this.bolt.visible = true;
    this.boltT = 0.18;
    game.audio.play('thunder', 1);
    game.particles.burst(new THREE.Vector3(s.x, s.y + 0.5, s.z), 0xcfe0ff, 30, 7, 0.12);
    game.cameraRig.shake(0.35);
    const pp = game.player.body.pos;
    const sheltered = game.shelter.indoors;
    if (!sheltered && Math.hypot(pp.x - s.x, pp.z - s.z) < 2.6 && Math.abs(pp.y - s.y) < 3) {
      game.damagePlayer(32, new THREE.Vector3(s.x, s.y, s.z), { knock: 6, unblockable: true });
      game.events.emit('notify', { text: '벼락에 맞았다! 폭풍우 속에서는 지붕 아래로 피하자', kind: 'warn' });
    }
    for (const e of game.enemies.list) {
      if (e.removed || e.state === 'dead') continue;
      if (Math.hypot(e.body.pos.x - s.x, e.body.pos.z - s.z) < 2.6) game.damageEnemyBy(e, 45, new THREE.Vector3(e.body.pos.x - s.x, 0, e.body.pos.z - s.z).normalize());
    }
  }
}
