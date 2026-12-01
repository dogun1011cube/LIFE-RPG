import * as THREE from 'three';
import { LOCATIONS, type LocationDef } from '../data/locations';
import { mulberry32 } from '../core/Random';
import type { Terrain } from './Terrain';
import type { CollisionWorld, BoxCollider } from './Colliders';
import { boxGeo, woodTexture, clothTexture, glowTexture, pirateFlagTexture } from './textures';
import { createCampfire, createChest, createFlame, ruinStoneMaterial, type Flame } from './props';
import { BRAZIERS, LAVA_POOLS } from '../data/ember';
import { FROZEN_LAKE, VOLCANO } from './Terrain';
import { COVE, LIGHTHOUSE, MOORED_SHIP } from '../data/pirates';
import { buildPirateShip } from '../entities/ShipModels';

export type LandmarkInteractKind = 'lore' | 'chest' | 'altar' | 'station' | 'dungeon' | 'brazier' | 'seal' | 'fish' | 'lamp';

export interface LandmarkInteractable {
  id: string;
  kind: LandmarkInteractKind;
  locationId: string;
  pos: THREE.Vector3;
  radius: number;
  label: string;
  /** for chests: mesh to hide once opened */
  object?: THREE.Object3D;
}

export interface LightSource {
  pos: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
}

/** Hand-placed points of interest: ruins, camp, shipwreck... built procedurally from primitives. */
export class Landmarks {
  readonly group = new THREE.Group();
  readonly interactables: LandmarkInteractable[] = [];
  readonly lights: LightSource[] = [];
  readonly safeZones: { x: number; z: number; r: number }[] = [];
  private flames: Flame[] = [];
  private pulses: { mat: THREE.MeshStandardMaterial; base: number; speed: number }[] = [];
  private stone = ruinStoneMaterial();
  private darkStone = new THREE.MeshStandardMaterial({ color: 0x7d776c, roughness: 0.95 });
  private wood = new THREE.MeshStandardMaterial({ color: 0x9a7048, map: woodTexture('#8a6038'), roughness: 0.9 });
  private time = 0;
  /** 잿불 섬: braziers (lit by the player), the crater seal, lava pools, smoke */
  readonly lavaPools = LAVA_POOLS;
  private brazierFx: { flame: Flame; light: LightSource; lit: boolean }[] = [];
  private sealMat: THREE.MeshStandardMaterial | null = null;
  private smoke: THREE.Sprite[] = [];
  private lavaMats: THREE.MeshStandardMaterial[] = [];
  /** 산호 섬: the lighthouse lamp and Red Beard's moored ship */
  private lamp: { flame: Flame; light: LightSource; glass: THREE.MeshStandardMaterial; beam: THREE.Mesh } | null = null;
  private moored: THREE.Group | null = null;

  constructor(
    private terrain: Terrain,
    private colliders: CollisionWorld,
  ) {
    this.group.name = 'landmarks';
    for (const loc of LOCATIONS) this.build(loc);
  }

  private y(x: number, z: number) {
    return this.terrain.heightAt(x, z);
  }

  /** Adds a box mesh (optionally rotated around Y) with an AABB collider. */
  private box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, rotY = 0, collide = true, tilt = 0): THREE.Mesh {
    const m = new THREE.Mesh(boxGeo(w, h, d, 2), mat);
    m.position.set(x, y + h / 2, z);
    m.rotation.set(tilt, rotY, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    if (collide) {
      const c = Math.abs(Math.cos(rotY));
      const s = Math.abs(Math.sin(rotY));
      const hw = (w * c + d * s) / 2;
      const hd = (w * s + d * c) / 2;
      const col: BoxCollider = { kind: 'box', minX: x - hw, maxX: x + hw, minY: y - 0.5, maxY: y + h, minZ: z - hd, maxZ: z + hd, owner: 'landmark' };
      this.colliders.add(col);
    }
    return m;
  }

  private cylinder(r: number, h: number, x: number, y: number, z: number, mat: THREE.Material, collide = true, sides = 10): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, sides), mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.group.add(m);
    if (collide) this.colliders.add({ kind: 'circle', x, z, r, minY: y - 0.5, maxY: y + h, owner: 'landmark' });
    return m;
  }

  private tablet(loc: LocationDef, x: number, z: number, rotY: number) {
    const y = this.y(x, z);
    const slab = this.box(1.2, 1.6, 0.25, x, y - 0.1, z, this.darkStone, rotY);
    slab.rotation.x = -0.08;
    const runeMat = new THREE.MeshStandardMaterial({ color: 0x5fe0d8, emissive: 0x5fe0d8, emissiveIntensity: 0.8, roughness: 0.4 });
    this.pulses.push({ mat: runeMat, base: 0.8, speed: 2 });
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), runeMat);
    rune.position.set(x + Math.sin(rotY) * 0.135, y + 0.85, z + Math.cos(rotY) * 0.135);
    rune.rotation.y = rotY;
    this.group.add(rune);
    this.interactables.push({ id: `lore_${loc.id}`, kind: 'lore', locationId: loc.id, pos: new THREE.Vector3(x, y + 1, z), radius: 2.4, label: `읽기: ${loc.lore.title}` });
  }

  private chest(loc: LocationDef, x: number, z: number, rotY: number) {
    const y = this.y(x, z);
    const c = createChest(0x7a4a2a);
    c.position.set(x, y, z);
    c.rotation.y = rotY;
    this.group.add(c);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd27a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(2.2, 2.2, 1);
    glow.position.y = 0.6;
    c.add(glow);
    this.interactables.push({ id: `chest_${loc.id}`, kind: 'chest', locationId: loc.id, pos: new THREE.Vector3(x, y + 0.5, z), radius: 2.2, label: '열기: 오래된 상자', object: c });
  }

  private build(loc: LocationDef) {
    const rng = mulberry32(loc.x * 13 + loc.z * 7);
    const cx = loc.x;
    const cz = loc.z;
    const base = this.y(cx, cz);
    switch (loc.kind) {
      case 'camp': {
        const { group, flame } = createCampfire();
        group.position.set(cx, base, cz);
        this.group.add(group);
        this.flames.push(flame);
        this.colliders.add({ kind: 'circle', x: cx, z: cz, r: 0.6, minY: base - 1, maxY: base + 0.4, owner: 'landmark' });
        this.lights.push({ pos: new THREE.Vector3(cx, base + 1, cz), color: 0xff8a3a, intensity: 18, distance: 16 });
        this.safeZones.push({ x: cx, z: cz, r: 30 });
        this.interactables.push({ id: 'camp_fire', kind: 'station', locationId: loc.id, pos: new THREE.Vector3(cx, base + 0.5, cz), radius: 2.4, label: '요리하기: 모닥불' });
        // log seats
        for (const [a, len] of [
          [0.4, 1.8],
          [2.3, 1.6],
          [4.1, 1.7],
        ] as const) {
          const x = cx + Math.cos(a) * 2.4;
          const z = cz + Math.sin(a) * 2.4;
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, len, 8), new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.95 }));
          log.rotation.z = Math.PI / 2;
          log.rotation.y = -a + Math.PI / 2;
          log.position.set(x, this.y(x, z) + 0.2, z);
          log.castShadow = true;
          log.receiveShadow = true;
          this.group.add(log);
        }
        // tent
        const tx = cx - 5;
        const tz = cz - 3;
        const ty = this.y(tx, tz);
        const cloth = new THREE.MeshStandardMaterial({ color: 0xc9b48a, map: clothTexture('#c9b48a'), roughness: 0.95, side: THREE.DoubleSide });
        const tentGeo = new THREE.CylinderGeometry(1.6, 1.6, 3, 3, 1, true);
        const tent = new THREE.Mesh(tentGeo, cloth);
        tent.rotation.z = Math.PI / 2;
        tent.rotation.y = 0.5;
        tent.position.set(tx, ty + 0.8, tz);
        tent.castShadow = true;
        this.group.add(tent);
        this.colliders.add({ kind: 'box', minX: tx - 1.5, maxX: tx + 1.5, minZ: tz - 1.4, maxZ: tz + 1.4, minY: ty - 1, maxY: ty + 2.2, owner: 'landmark' });
        // crates
        this.box(0.8, 0.8, 0.8, cx + 4.5, this.y(cx + 4.5, cz - 2), cz - 2, this.wood, 0.3);
        this.box(0.6, 0.6, 0.6, cx + 5.3, this.y(cx + 5.3, cz - 1.2), cz - 1.2, this.wood, 0.9);
        this.tablet(loc, cx - 3.6, cz + 3.2, 2.3);
        break;
      }
      case 'tower': {
        const s = 6;
        const heights = [9, 6.5, 3.5, 8];
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
        const floorY = base;
        this.box(s + 1.2, 0.4, s + 1.2, cx, floorY - 0.3, cz, this.stone);
        corners.forEach(([sx, sz], i) => this.box(1.2, heights[i], 1.2, cx + (sx * s) / 2, floorY, cz + (sz * s) / 2, this.stone));
        // walls with gaps
        this.box(s - 1.2, 3.5, 0.6, cx, floorY, cz - s / 2, this.stone);
        this.box(0.6, 2.2, s - 1.2, cx + s / 2, floorY, cz, this.stone);
        this.box(0.6, 4.5, 2.0, cx - s / 2, floorY, cz - 1.4, this.stone);
        this.box(1.6, 1.4, 0.6, cx - 1.5, floorY, cz + s / 2, this.stone);
        // upper floor remains
        this.box(3.5, 0.35, 3.0, cx + 1.0, floorY + 5.8, cz - 1.2, this.wood, 0, false);
        // rubble
        for (let i = 0; i < 14; i++) {
          const a = rng() * Math.PI * 2;
          const r = 4.5 + rng() * 6;
          const x = cx + Math.cos(a) * r;
          const z = cz + Math.sin(a) * r;
          const sz = 0.4 + rng() * 0.8;
          this.box(sz, sz * 0.7, sz, x, this.y(x, z) - 0.1, z, this.stone, rng() * 3, sz > 0.8, (rng() - 0.5) * 0.4);
        }
        this.chest(loc, cx + 1.2, cz + 1.0, Math.PI);
        this.tablet(loc, cx - 1.6, cz + 0.6, 0.4);
        break;
      }
      case 'stones': {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = cx + Math.cos(a) * 9;
          const z = cz + Math.sin(a) * 9;
          const h = 3.2 + rng() * 2;
          const m = this.box(1.1, h, 0.7, x, this.y(x, z) - 0.3, z, this.darkStone, -a + Math.PI / 2);
          m.rotation.x = (rng() - 0.5) * 0.15;
          m.rotation.z = (rng() - 0.5) * 0.15;
          if (i % 3 === 0) {
            // lintel on some pairs
            const a2 = ((i + 1) / n) * Math.PI * 2;
            const x2 = cx + Math.cos(a2) * 9;
            const z2 = cz + Math.sin(a2) * 9;
            const lin = new THREE.Mesh(boxGeo(1.0, 0.6, Math.hypot(x2 - x, z2 - z) + 1.2, 2), this.darkStone);
            lin.position.set((x + x2) / 2, this.y(x, z) + Math.min(h, 3.6) + 0.1, (z + z2) / 2);
            lin.lookAt(x2, lin.position.y, z2);
            lin.castShadow = true;
            this.group.add(lin);
          }
        }
        // central altar
        this.box(2.4, 0.9, 1.4, cx, base - 0.1, cz, this.stone);
        const runeMat = new THREE.MeshStandardMaterial({ color: 0x5fe0d8, emissive: 0x5fe0d8, emissiveIntensity: 1, roughness: 0.4 });
        this.pulses.push({ mat: runeMat, base: 1, speed: 1.3 });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 24), runeMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(cx, base + 0.81, cz);
        this.group.add(ring);
        this.interactables.push({ id: `lore_${loc.id}`, kind: 'lore', locationId: loc.id, pos: new THREE.Vector3(cx, base + 1, cz), radius: 2.6, label: `읽기: ${loc.lore.title}` });
        break;
      }
      case 'shrine': {
        // stepped platform
        const tiers = [
          [24, 0.5],
          [18, 0.5],
          [11, 0.5],
        ] as const;
        let y = base - 0.2;
        for (const [size, h] of tiers) {
          this.box(size, h, size, cx, y, cz, this.stone);
          y += h;
        }
        const top = y;
        // pillars
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const x = cx + Math.cos(a) * 10.2;
          const z = cz + Math.sin(a) * 10.2;
          const broken = i % 3 === 1;
          const h = broken ? 1.5 + rng() * 1.5 : 6.5;
          this.cylinder(0.55, h, x, base + 0.3, z, this.stone);
          if (!broken) this.box(1.4, 0.4, 1.4, x, base + 0.3 + h, z, this.stone, a, false);
          else {
            const fx = x + Math.cos(a + 1.2) * 2.5;
            const fz = z + Math.sin(a + 1.2) * 2.5;
            const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 3.5, 10), this.stone);
            fallen.rotation.z = Math.PI / 2;
            fallen.rotation.y = a;
            fallen.position.set(fx, this.y(fx, fz) + 0.4, fz);
            fallen.castShadow = true;
            this.group.add(fallen);
          }
        }
        // altar
        this.box(2.2, 1.1, 2.2, cx, top, cz, this.darkStone);
        const crystalMat = new THREE.MeshStandardMaterial({ color: 0x5fe0d8, emissive: 0x2ab8c8, emissiveIntensity: 1.2, roughness: 0.2 });
        this.pulses.push({ mat: crystalMat, base: 1.2, speed: 1.6 });
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), crystalMat);
        crystal.scale.set(1, 1.8, 1);
        crystal.position.set(cx, top + 1.1 + 0.9, cz);
        crystal.name = 'shrineCrystal';
        this.group.add(crystal);
        this.interactables.push({ id: 'shrine_altar', kind: 'altar', locationId: loc.id, pos: new THREE.Vector3(cx, top + 1, cz), radius: 2.8, label: '고대 인장 바치기' });
        this.tablet(loc, cx + 4, cz + 7.5, 0.3);
        break;
      }
      case 'crystal': {
        const crystalMat = new THREE.MeshStandardMaterial({ color: 0x6fe6f6, emissive: 0x2ab8d8, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1, flatShading: true });
        this.pulses.push({ mat: crystalMat, base: 0.9, speed: 0.9 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + rng();
          const r = i === 0 ? 0 : 3 + rng() * 5;
          const x = cx + Math.cos(a) * r;
          const z = cz + Math.sin(a) * r;
          const h = i === 0 ? 8 : 2.5 + rng() * 3.5;
          const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), crystalMat);
          m.scale.set(h * 0.18, h * 0.6, h * 0.18);
          m.position.set(x, this.y(x, z) + h * 0.35, z);
          m.rotation.set((rng() - 0.5) * 0.5, rng() * 3, (rng() - 0.5) * 0.5);
          m.castShadow = true;
          this.group.add(m);
          this.colliders.add({ kind: 'circle', x, z, r: h * 0.16 + 0.2, minY: this.y(x, z) - 1, maxY: this.y(x, z) + h, owner: 'landmark' });
        }
        this.lights.push({ pos: new THREE.Vector3(cx, base + 4, cz), color: 0x5fe0f0, intensity: 14, distance: 20 });
        this.tablet(loc, cx + 6, cz + 6, 0.8);
        break;
      }
      case 'crypt': {
        // grassy burial mound with a stone archway and steps leading down
        const moundMat = new THREE.MeshStandardMaterial({ color: 0x4f6f34, roughness: 1, flatShading: true });
        const mound = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), moundMat);
        mound.scale.set(1, 0.55, 1);
        mound.position.set(cx, base - 0.6, cz - 6);
        mound.receiveShadow = true;
        mound.castShadow = true;
        this.group.add(mound);
        this.colliders.add({ kind: 'circle', x: cx, z: cz - 6, r: 8.2, minY: base - 2, maxY: base + 4.2, owner: 'landmark' });
        this.box(1.0, 4.2, 1.0, cx - 2.1, base, cz + 2.2, this.stone);
        this.box(1.0, 4.2, 1.0, cx + 2.1, base, cz + 2.2, this.stone);
        this.box(5.4, 0.9, 1.2, cx, base + 4.2, cz + 2.2, this.darkStone);
        // dark doorway
        const door = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.1), new THREE.MeshBasicMaterial({ color: 0x050405 }));
        door.position.set(cx, base + 2.05, cz + 1.75);
        this.group.add(door);
        for (let i = 0; i < 3; i++) this.box(3.2, 0.25, 0.8, cx, base - 0.1 - i * 0.12, cz + 3.4 + i * 0.8, this.stone, 0, false);
        const runeMat = new THREE.MeshStandardMaterial({ color: 0xb06aff, emissive: 0x8a4aff, emissiveIntensity: 1.2 });
        this.pulses.push({ mat: runeMat, base: 1.2, speed: 1.4 });
        for (const [x, kind] of [
          [-1.2, 0],
          [0, 1],
          [1.2, 2],
        ] as const) {
          const geo = kind === 0 ? new THREE.CircleGeometry(0.22, 14) : kind === 1 ? new THREE.RingGeometry(0.12, 0.22, 14, 1, 0.6, Math.PI * 1.4) : new THREE.CircleGeometry(0.2, 5);
          const m = new THREE.Mesh(geo, runeMat);
          m.position.set(cx + x, base + 4.65, cz + 2.81);
          this.group.add(m);
        }
        this.lights.push({ pos: new THREE.Vector3(cx, base + 2, cz + 3), color: 0xb06aff, intensity: 8, distance: 12 });
        this.interactables.push({ id: 'crypt_door', kind: 'dungeon', locationId: loc.id, pos: new THREE.Vector3(cx, base + 1, cz + 2.4), radius: 2.8, label: '묘소로 들어가기' });
        this.tablet(loc, cx + 4.5, cz + 4.5, -0.5);
        break;
      }
      case 'cave': {
        // a jagged basalt arch on the volcano's flank, lit from within by lava
        const rock = new THREE.MeshStandardMaterial({ color: 0x3a3330, roughness: 0.95, flatShading: true });
        for (const [ox, oz, s, h] of [
          [-3.2, 0, 1.6, 4.6],
          [3.2, 0, 1.6, 4.4],
          [-2.2, -1.5, 1.8, 5.5],
          [2.4, -1.6, 1.7, 5.2],
          [0, -2.4, 3.2, 6.4],
        ] as const) {
          const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock);
          m.scale.set(1, h / (s * 2), 1);
          m.position.set(cx + ox, base + h / 2 - 0.3, cz + oz);
          m.castShadow = true;
          m.receiveShadow = true;
          this.group.add(m);
          this.colliders.add({ kind: 'circle', x: cx + ox, z: cz + oz, r: s * 0.9, minY: base - 1, maxY: base + h, owner: 'landmark' });
        }
        const lintel = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 0), rock);
        lintel.scale.set(2.4, 0.7, 1);
        lintel.position.set(cx, base + 4.6, cz + 0.2);
        lintel.castShadow = true;
        this.group.add(lintel);
        const glowMat = new THREE.MeshBasicMaterial({ color: 0x2a0a04 });
        const door = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.0), glowMat);
        door.position.set(cx, base + 2, cz + 0.6);
        this.group.add(door);
        const lavaMat = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff4a0a, emissiveIntensity: 1.5 });
        this.pulses.push({ mat: lavaMat, base: 1.5, speed: 1.2 });
        const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), lavaMat);
        crack.rotation.x = -Math.PI / 2;
        crack.position.set(cx + 0.3, base + 0.05, cz + 2.6);
        this.group.add(crack);
        this.lights.push({ pos: new THREE.Vector3(cx, base + 1.6, cz + 1.4), color: 0xff6a2a, intensity: 14, distance: 12 });
        this.interactables.push({ id: 'cave_door', kind: 'dungeon', locationId: loc.id, pos: new THREE.Vector3(cx, base + 1, cz + 1.4), radius: 2.8, label: '용암 동굴로 들어가기' });
        this.tablet(loc, cx + 4.2, cz + 4, -0.5);
        break;
      }
      case 'hut': {
        // a snowed-in log cabin with a smoking chimney and a fire pit
        const logMat = new THREE.MeshStandardMaterial({ color: 0x7a5232, map: woodTexture('#6a4426'), roughness: 0.9 });
        const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.9 });
        const hx = cx - 3;
        const hz = cz - 3;
        const hy = this.y(hx, hz);
        this.box(5.2, 2.6, 4.2, hx, hy - 0.2, hz, logMat, 0.2);
        const roofL = new THREE.Mesh(boxGeo(5.8, 0.25, 2.8, 2), snowMat);
        roofL.position.set(hx, hy + 3.0, hz + 1.0);
        roofL.rotation.set(0.62, 0.2, 0);
        const roofR = roofL.clone();
        roofR.position.set(hx, hy + 3.0, hz - 1.0);
        roofR.rotation.set(-0.62, 0.2, 0);
        this.group.add(roofL, roofR);
        this.box(0.7, 2.2, 0.7, hx + 1.6, hy + 2.2, hz - 0.8, this.darkStone, 0.2, false);
        const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.8), new THREE.MeshStandardMaterial({ color: 0x3a2618 }));
        door.position.set(hx + Math.sin(0.2) * 2.13, hy + 0.9, hz + Math.cos(0.2) * 2.13);
        door.rotation.y = 0.2;
        this.group.add(door);
        for (let i = 0; i < 6; i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x9a948c, transparent: true, opacity: 0.3, depthWrite: false }));
          sp.position.set(hx + 1.6, hy + 4.8 + i * 1.6, hz - 0.8);
          sp.scale.setScalar(1.5 + i * 0.8);
          sp.userData.phase = i / 6;
          sp.userData.chimney = [hx + 1.6, hy + 4.4, hz - 0.8];
          this.smoke.push(sp);
          this.group.add(sp);
        }
        const { group, flame } = createCampfire();
        group.position.set(cx + 2, this.y(cx + 2, cz + 2), cz + 2);
        this.group.add(group);
        this.flames.push(flame);
        this.colliders.add({ kind: 'circle', x: cx + 2, z: cz + 2, r: 0.6, minY: base - 1, maxY: base + 0.4, owner: 'landmark' });
        this.lights.push({ pos: new THREE.Vector3(cx + 2, this.y(cx + 2, cz + 2) + 1, cz + 2), color: 0xff8a3a, intensity: 18, distance: 16 });
        this.safeZones.push({ x: cx, z: cz, r: 24 });
        this.interactables.push({ id: 'hut_fire', kind: 'station', locationId: loc.id, pos: new THREE.Vector3(cx + 2, base + 0.5, cz + 2), radius: 2.4, label: '요리하기: 모닥불' });
        // fur drying rack
        for (const x of [-0.9, 0.9]) this.cylinder(0.06, 1.8, cx + 4 + x, this.y(cx + 4, cz - 2), cz - 2, this.wood, false, 6);
        const pelt = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshStandardMaterial({ color: 0xc8b8a0, roughness: 1, side: THREE.DoubleSide }));
        pelt.position.set(cx + 4, this.y(cx + 4, cz - 2) + 1.2, cz - 2);
        this.group.add(pelt);
        this.chest(loc, cx - 5.5, cz + 1.5, 0.4);
        this.tablet(loc, cx + 1, cz + 5, 0.3);
        break;
      }
      case 'lake': {
        // a sheet of ice over the sunken basin, walkable, with fishing holes
        const r = FROZEN_LAKE.r + 2;
        const iceMat = new THREE.MeshStandardMaterial({ color: 0xcfeaf8, roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.88 });
        const ice = new THREE.Mesh(new THREE.CircleGeometry(r, 40), iceMat);
        ice.rotation.x = -Math.PI / 2;
        ice.position.set(FROZEN_LAKE.x, 0.08, FROZEN_LAKE.z);
        ice.receiveShadow = true;
        this.group.add(ice);
        const bands = 9;
        const w = (2 * r) / bands;
        for (let k = 0; k < bands; k++) {
          const z0 = FROZEN_LAKE.z - r + k * w;
          const zc = Math.abs(z0 + w / 2 - FROZEN_LAKE.z);
          const half = Math.sqrt(Math.max(0, r * r - zc * zc));
          this.colliders.add({ kind: 'box', minX: FROZEN_LAKE.x - half, maxX: FROZEN_LAKE.x + half, minZ: z0, maxZ: z0 + w, minY: -4, maxY: 0.08, owner: 'landmark' });
        }
        const holeMat = new THREE.MeshBasicMaterial({ color: 0x0a2a3a });
        for (const [ox, oz] of [
          [-6, -4],
          [5, 3],
          [-2, 9],
        ] as const) {
          const hole = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), holeMat);
          hole.rotation.x = -Math.PI / 2;
          hole.position.set(FROZEN_LAKE.x + ox, 0.1, FROZEN_LAKE.z + oz);
          this.group.add(hole);
          this.interactables.push({ id: `fish_${ox}_${oz}`, kind: 'fish', locationId: loc.id, pos: new THREE.Vector3(FROZEN_LAKE.x + ox, 0.6, FROZEN_LAKE.z + oz), radius: 2.0, label: '얼음 낚시 (낚싯대 필요)' });
        }
        this.tablet(loc, FROZEN_LAKE.x - r - 3, FROZEN_LAKE.z + 2, Math.PI / 2);
        break;
      }
      case 'keep': {
        // the ruined, ice-bound fortress: broken walls, two towers and a frozen gate
        const iceStone = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture('#9aaab8'), roughness: 0.6 });
        const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe6f8, roughness: 0.1, transparent: true, opacity: 0.8, emissive: 0x2a6a8a, emissiveIntensity: 0.3 });
        for (const [ox, oz, w, h, d] of [
          [-7, -2, 6, 6, 1.6],
          [7, -2, 6, 5.2, 1.6],
          [-10, -7, 1.6, 4.5, 8],
          [10, -7, 1.6, 3.6, 8],
        ] as const) this.box(w, h, d, cx + ox, base - 0.3, cz + oz, this.darkStone);
        for (const ox of [-4.2, 4.2]) {
          this.cylinder(1.6, 9, cx + ox, base - 0.3, cz - 1, this.darkStone, true, 8);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.4, 8), iceMat);
          cap.position.set(cx + ox, base + 9.8, cz - 1);
          this.group.add(cap);
        }
        this.box(4.4, 1.4, 1.8, cx, base + 4.6, cz - 1, this.darkStone, 0, false);
        const gate = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.6), iceMat);
        gate.position.set(cx, base + 2.3, cz - 0.05);
        this.group.add(gate);
        const dark = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), new THREE.MeshBasicMaterial({ color: 0x06121a }));
        dark.position.set(cx, base + 2.2, cz - 0.4);
        this.group.add(dark);
        for (let i = 0; i < 7; i++) {
          const ic = new THREE.Mesh(new THREE.ConeGeometry(0.15 + (i % 3) * 0.06, 0.8 + (i % 4) * 0.3, 5), iceMat);
          ic.rotation.x = Math.PI;
          ic.position.set(cx - 1.8 + i * 0.6, base + 3.7 - (i % 4) * 0.15, cz + 0.05);
          this.group.add(ic);
        }
        void iceStone;
        this.lights.push({ pos: new THREE.Vector3(cx, base + 2.5, cz + 1.5), color: 0x8ad8ff, intensity: 10, distance: 12 });
        this.interactables.push({ id: 'keep_door', kind: 'dungeon', locationId: loc.id, pos: new THREE.Vector3(cx, base + 1, cz + 0.8), radius: 2.8, label: '얼어붙은 성채로 들어가기' });
        this.tablet(loc, cx + 4.5, cz + 4.5, -0.5);
        break;
      }
      case 'landing': {
        const { group, flame } = createCampfire();
        group.position.set(cx, base, cz);
        this.group.add(group);
        this.flames.push(flame);
        this.colliders.add({ kind: 'circle', x: cx, z: cz, r: 0.6, minY: base - 1, maxY: base + 0.4, owner: 'landmark' });
        this.lights.push({ pos: new THREE.Vector3(cx, base + 1, cz), color: 0xff8a3a, intensity: 18, distance: 16 });
        this.safeZones.push({ x: cx, z: cz, r: 26 });
        this.interactables.push({ id: 'landing_fire', kind: 'station', locationId: loc.id, pos: new THREE.Vector3(cx, base + 0.5, cz), radius: 2.4, label: '요리하기: 모닥불' });
        // a wrecked jetty reaching into the sea (north unless the location says otherwise)
        const f = loc.facing ?? 0;
        const fx = Math.sin(f);
        const fz = -Math.cos(f);
        for (let i = 0; i < 7; i++) {
          const along = 6 + i * 1.4;
          const px = cx + fx * along + (i % 2) * 0.3 * -fz;
          const pz = cz + fz * along + (i % 2) * 0.3 * fx;
          const plank = new THREE.Mesh(boxGeo(2.2, 0.12, 1.1, 2), this.wood);
          plank.position.set(px, Math.max(this.y(px, pz), 0) + 0.35 - i * 0.04, pz);
          plank.rotation.set(0, -f + (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.15);
          plank.castShadow = true;
          this.group.add(plank);
          if (i % 2 === 0)
            for (const side of [-1, 1]) {
              const sx = px - fz * side;
              const sz = pz + fx * side;
              this.cylinder(0.12, 2.2, sx, Math.min(this.y(sx, sz), 0) - 1.4, sz, this.wood, false, 6);
            }
        }
        // signpost (lore) and supplies
        this.tablet(loc, cx + 3.5, cz + 2.5, 2.6);
        this.box(0.8, 0.8, 0.8, cx - 3.5, this.y(cx - 3.5, cz + 1.5), cz + 1.5, this.wood, 0.4);
        break;
      }
      case 'outpost': {
        const cloth = new THREE.MeshStandardMaterial({ color: 0xa89878, map: clothTexture('#a89878'), roughness: 0.95, side: THREE.DoubleSide });
        for (const [ox, oz, ry] of [
          [-4, -3, 0.4],
          [4, -4, -0.5],
          [0, 5, 1.6],
        ] as const) {
          const tx = cx + ox;
          const tz = cz + oz;
          const ty = this.y(tx, tz);
          const tent = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.8, 3, 1, true), cloth);
          tent.rotation.z = Math.PI / 2;
          tent.rotation.y = ry;
          tent.position.set(tx, ty + 0.75, tz);
          tent.castShadow = true;
          this.group.add(tent);
          this.colliders.add({ kind: 'box', minX: tx - 1.4, maxX: tx + 1.4, minZ: tz - 1.4, maxZ: tz + 1.4, minY: ty - 1, maxY: ty + 2, owner: 'landmark' });
        }
        // cold fire pit, crates, a broken cart
        const pit = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.18, 6, 12), this.darkStone);
        pit.rotation.x = -Math.PI / 2;
        pit.position.set(cx, base + 0.1, cz);
        this.group.add(pit);
        this.box(0.8, 0.8, 0.8, cx + 2.5, this.y(cx + 2.5, cz + 1), cz + 1, this.wood, 0.2);
        this.box(0.7, 0.7, 0.7, cx + 3.2, this.y(cx + 3.2, cz + 1.8), cz + 1.8, this.wood, 0.9);
        this.box(2.4, 0.5, 1.2, cx - 5, this.y(cx - 5, cz + 3) + 0.3, cz + 3, this.wood, 0.7, true, 0.25);
        this.chest(loc, cx - 1.5, cz - 4.5, 0.2);
        this.tablet(loc, cx + 1.5, cz + 2.5, -0.4);
        this.safeZones.push({ x: cx, z: cz, r: 14 });
        break;
      }
      case 'crater': {
        const floor = VOLCANO.floor;
        // lava pools on the crater floor
        const crustMat = new THREE.MeshStandardMaterial({ color: 0x2a2220, roughness: 0.9, emissive: 0x5a1a06, emissiveIntensity: 0.35 });
        for (const p of LAVA_POOLS) {
          const mat = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff4a0a, emissiveIntensity: 1.6, roughness: 0.6 });
          this.lavaMats.push(mat);
          const pool = new THREE.Mesh(new THREE.CircleGeometry(p.r, 18), mat);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(p.x, this.y(p.x, p.z) + 0.06, p.z);
          this.group.add(pool);
          // a dark basalt crust, faintly hot at the edge (a grey ring looked painted on)
          const crust = new THREE.Mesh(new THREE.RingGeometry(p.r, p.r + 0.6, 18), crustMat);
          crust.rotation.x = -Math.PI / 2;
          crust.position.set(p.x, this.y(p.x, p.z) + 0.05, p.z);
          this.group.add(crust);
          this.lights.push({ pos: new THREE.Vector3(p.x, this.y(p.x, p.z) + 1.2, p.z), color: 0xff6a2a, intensity: 14, distance: 12 });
        }
        // obsidian spires around the rim
        const obs = new THREE.MeshStandardMaterial({ color: 0x1e1828, roughness: 0.15, metalness: 0.3, emissive: 0x2a1040, emissiveIntensity: 0.4 });
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + 0.2;
          const x = cx + Math.cos(a) * (VOLCANO.craterR + 2);
          const z = cz + Math.sin(a) * (VOLCANO.craterR + 2);
          const h = 2.5 + rng() * 3;
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.6, h, 5), obs);
          spire.position.set(x, this.y(x, z) + h / 2 - 0.3, z);
          spire.rotation.z = (rng() - 0.5) * 0.3;
          spire.castShadow = true;
          this.group.add(spire);
          this.colliders.add({ kind: 'circle', x, z, r: 0.55, minY: this.y(x, z) - 1, maxY: this.y(x, z) + h, owner: 'landmark' });
        }
        // the seal: a rune ring in the middle of the crater
        this.sealMat = new THREE.MeshStandardMaterial({ color: 0x3a2a24, emissive: 0xff4a0a, emissiveIntensity: 0.15, roughness: 0.5, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.0, 32), this.sealMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(cx, floor + 0.08, cz);
        this.group.add(ring);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const rune = new THREE.Mesh(new THREE.CircleGeometry(0.35, 3), this.sealMat);
          rune.rotation.x = -Math.PI / 2;
          rune.rotation.z = a;
          rune.position.set(cx + Math.cos(a) * 3.8, floor + 0.08, cz + Math.sin(a) * 3.8);
          this.group.add(rune);
        }
        this.interactables.push({ id: 'crater_seal', kind: 'seal', locationId: loc.id, pos: new THREE.Vector3(cx, floor + 0.5, cz), radius: 3.4, label: '봉인 살펴보기' });
        this.tablet(loc, cx - 8, cz + 9, 2.4);
        // smoke rising from the crater
        for (let i = 0; i < 8; i++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6a625c, transparent: true, opacity: 0.35, depthWrite: false }));
          sp.position.set(cx + (rng() - 0.5) * 6, floor + 6 + i * 4, cz + (rng() - 0.5) * 6);
          sp.scale.setScalar(8 + i * 2);
          sp.userData.phase = i / 8;
          this.smoke.push(sp);
          this.group.add(sp);
        }
        // three obsidian braziers on the slopes
        for (const b of BRAZIERS) {
          const by = this.y(b.x, b.z);
          this.cylinder(0.75, 1.0, b.x, by - 0.2, b.z, obs, true, 6);
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.6, 0.45, 8), obs);
          bowl.position.set(b.x, by + 1.0, b.z);
          bowl.castShadow = true;
          this.group.add(bowl);
          const flame = createFlame(1.6);
          flame.group.position.set(b.x, by + 1.2, b.z);
          flame.group.visible = false;
          this.group.add(flame.group);
          this.flames.push(flame);
          const light: LightSource = { pos: new THREE.Vector3(b.x, by + 2.2, b.z), color: 0xff6a2a, intensity: 0, distance: 16 };
          this.lights.push(light);
          this.brazierFx.push({ flame, light, lit: false });
          this.interactables.push({ id: `brazier_${b.id}`, kind: 'brazier', locationId: loc.id, pos: new THREE.Vector3(b.x, by + 1, b.z), radius: 2.6, label: '흑요석 화로에 불 붙이기 (숯 2)' });
        }
        break;
      }
      case 'lighthouse': {
        // a striped stone tower on the cape; its lamp can be relit
        const white = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.85 });
        const red = new THREE.MeshStandardMaterial({ color: 0xa83a2a, roughness: 0.8 });
        this.cylinder(3.4, 1.2, cx, base - 0.4, cz, this.darkStone, true, 12);
        let y = base + 0.8;
        for (let k = 0; k < 5; k++) {
          const r0 = 2.5 - k * 0.2;
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.2, r0, 2.6, 14), k % 2 ? red : white);
          seg.position.set(cx, y + 1.3, cz);
          seg.castShadow = true;
          seg.receiveShadow = true;
          this.group.add(seg);
          y += 2.6;
        }
        this.colliders.add({ kind: 'circle', x: cx, z: cz, r: 2.5, minY: base - 1, maxY: y, owner: 'landmark' });
        const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.25, 14), this.darkStone);
        gallery.position.set(cx, y + 0.1, cz);
        this.group.add(gallery);
        const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8f0, roughness: 0.1, transparent: true, opacity: 0.55, emissive: 0xffc870, emissiveIntensity: 0 });
        const room = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.2, 12, 1, true), glass);
        room.position.set(cx, y + 1.3, cz);
        this.group.add(room);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.6, 12), red);
        cap.position.set(cx, y + 3.2, cz);
        cap.castShadow = true;
        this.group.add(cap);
        const flame = createFlame(1.4);
        flame.group.position.set(cx, y + 0.5, cz);
        flame.group.visible = false;
        this.group.add(flame.group);
        this.flames.push(flame);
        const light: LightSource = { pos: new THREE.Vector3(cx, y + 1.4, cz), color: 0xffc070, intensity: 0, distance: 70 };
        this.lights.push(light);
        // a slowly turning beam (only while lit)
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(3.5, 40, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
        );
        beam.geometry.translate(0, -20, 0);
        beam.geometry.rotateZ(Math.PI / 2);
        beam.position.set(cx, y + 1.4, cz);
        beam.visible = false;
        this.group.add(beam);
        this.lamp = { flame, light, glass, beam };
        // the door, facing inland (south)
        const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
        door.position.set(cx, base + 1.8, cz + 2.52);
        this.group.add(door);
        this.interactables.push({ id: 'lighthouse_lamp', kind: 'lamp', locationId: loc.id, pos: new THREE.Vector3(cx, base + 1.5, cz + 3), radius: 2.6, label: `등대에 불 밝히기 (숯 ${LIGHTHOUSE.cost})` });
        for (let i = 0; i < 5; i++) {
          const a = rng() * Math.PI * 2;
          this.box(0.6 + rng() * 0.6, 0.4 + rng() * 0.4, 0.5 + rng() * 0.5, cx + Math.cos(a) * 5, this.y(cx + Math.cos(a) * 5, cz + Math.sin(a) * 5) - 0.1, cz + Math.sin(a) * 5, this.darkStone, rng() * 3, false);
        }
        this.tablet(loc, cx + 3.5, cz + 5, 0.5);
        break;
      }
      case 'cove': {
        // Red Beard's palisade camp: stakes around, a gate towards the lagoon (north), tents, cannon, flag
        const stake = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture('#6a4a2a'), roughness: 0.9 });
        const darkCloth = new THREE.MeshStandardMaterial({ color: 0x7a2a22, map: clothTexture('#7a2a22'), roughness: 0.95, side: THREE.DoubleSide });
        const tanCloth = new THREE.MeshStandardMaterial({ color: 0xa89070, map: clothTexture('#a89070'), roughness: 0.95, side: THREE.DoubleSide });
        const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.45, metalness: 0.6 });
        const R = COVE.r;
        const n = Math.round((Math.PI * 2 * R) / 1.0);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          // gate gap facing north (-z)
          if (Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))) < 0.2) continue;
          const x = cx + Math.cos(a) * R;
          const z = cz + Math.sin(a) * R;
          const h = 2.6 + rng() * 0.6;
          const y = this.y(x, z);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, h, 6), stake);
          post.position.set(x, y + h / 2 - 0.2, z);
          post.rotation.set((rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08);
          post.castShadow = true;
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.45, 6), stake);
          tip.position.set(x, y + h - 0.0, z);
          this.group.add(post, tip);
          this.colliders.add({ kind: 'circle', x, z, r: 0.42, minY: y - 1, maxY: y + h, owner: 'landmark' });
        }
        // gate posts with a skull sign
        for (const sx of [-2.6, 2.6]) this.cylinder(0.26, 4, cx + sx, base - 0.3, cz - R, stake, true, 7);
        this.box(6, 0.35, 0.35, cx, base + 3.4, cz - R, stake, 0, false);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshStandardMaterial({ map: pirateFlagTexture(), roughness: 0.9, side: THREE.DoubleSide }));
        sign.position.set(cx, base + 2.9, cz - R - 0.2);
        this.group.add(sign);
        // tents: two crew tents and the captain's big one at the back
        for (const [ox, oz, ry, sc, mat] of [
          [-8, 3, 0.3, 1, tanCloth],
          [8, -1, -0.4, 1, tanCloth],
          [0, 10, 0, 1.6, darkCloth],
        ] as const) {
          const tx = cx + ox;
          const tz = cz + oz;
          const ty = this.y(tx, tz);
          const tent = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * sc, 1.5 * sc, 3 * sc, 3, 1, true), mat);
          tent.rotation.z = Math.PI / 2;
          tent.rotation.y = ry;
          tent.position.set(tx, ty + 0.75 * sc, tz);
          tent.castShadow = true;
          this.group.add(tent);
          this.colliders.add({ kind: 'box', minX: tx - 1.4 * sc, maxX: tx + 1.4 * sc, minZ: tz - 1.3 * sc, maxZ: tz + 1.3 * sc, minY: ty - 1, maxY: ty + 2 * sc, owner: 'landmark' });
        }
        // campfire (not a safe place!)
        const { group, flame } = createCampfire();
        group.position.set(cx, base, cz - 3);
        this.group.add(group);
        this.flames.push(flame);
        this.colliders.add({ kind: 'circle', x: cx, z: cz - 3, r: 0.6, minY: base - 1, maxY: base + 0.4, owner: 'landmark' });
        this.lights.push({ pos: new THREE.Vector3(cx, base + 1, cz - 3), color: 0xff8a3a, intensity: 18, distance: 16 });
        // barrels and crates
        for (let i = 0; i < 9; i++) {
          const a = rng() * Math.PI * 2;
          const r = 5 + rng() * 7;
          const x = cx + Math.cos(a) * r;
          const z = cz + Math.sin(a) * r;
          if (Math.abs(x - cx) < 3 && z < cz) continue; // keep the path from the gate clear
          if (i % 2) this.cylinder(0.42, 1, x, this.y(x, z) - 0.05, z, stake, true, 9);
          else this.box(0.85, 0.85, 0.85, x, this.y(x, z) - 0.05, z, this.wood, rng() * 2);
        }
        // a cannon at the gate, aimed at the lagoon
        const carriage = this.box(1.1, 0.5, 1.6, cx + 5, base - 0.05, cz - R + 2.5, this.wood, 0);
        void carriage;
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2, 10), iron);
        barrel.rotation.x = Math.PI / 2 - 0.12;
        barrel.position.set(cx + 5, base + 0.75, cz - R + 2.2);
        barrel.castShadow = true;
        this.group.add(barrel);
        // the flag
        this.cylinder(0.1, 8, cx - 3, base - 0.2, cz + 7, stake, true, 6);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), new THREE.MeshStandardMaterial({ map: pirateFlagTexture(), roughness: 0.9, side: THREE.DoubleSide }));
        flag.position.set(cx - 1.9, base + 7, cz + 7);
        flag.name = 'pirateFlag';
        this.group.add(flag);
        // the captain's chest beside his tent (locked until he falls)
        this.chest(loc, cx + 3.5, cz + 9, Math.PI);
        this.tablet(loc, cx - 5, cz - R - 3, Math.PI);
        // Red Beard's ship, moored in the lagoon
        const ship = buildPirateShip();
        ship.group.position.set(MOORED_SHIP.x, -0.15, MOORED_SHIP.z);
        ship.group.rotation.y = MOORED_SHIP.yaw;
        this.group.add(ship.group);
        this.moored = ship.group;
        this.colliders.add({ kind: 'circle', x: MOORED_SHIP.x, z: MOORED_SHIP.z, r: 2.6, minY: -3, maxY: 3, owner: 'landmark' });
        break;
      }
      case 'wreck': {
        const rot = 0.6;
        const g = new THREE.Group();
        g.position.set(cx, base - 0.3, cz);
        g.rotation.set(0.08, rot, 0.25);
        const plank = this.wood;
        const hullL = new THREE.Mesh(boxGeo(0.3, 2.2, 12, 2), plank);
        hullL.position.set(-1.6, 1.0, 0);
        hullL.rotation.z = 0.35;
        const hullR = new THREE.Mesh(boxGeo(0.3, 1.6, 9, 2), plank);
        hullR.position.set(1.6, 0.7, -1.2);
        hullR.rotation.z = -0.35;
        const deck = new THREE.Mesh(boxGeo(3.2, 0.2, 10, 2), plank);
        deck.position.set(0, 0.2, -0.5);
        const keel = new THREE.Mesh(boxGeo(0.5, 0.5, 13, 2), plank);
        keel.position.set(0, -0.1, 0);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7, 8), plank);
        mast.position.set(0.4, 2.5, 1.5);
        mast.rotation.z = 0.9;
        for (const m of [hullL, hullR, deck, keel, mast]) {
          m.castShadow = true;
          m.receiveShadow = true;
          g.add(m);
        }
        this.group.add(g);
        this.colliders.add({ kind: 'box', minX: cx - 2.4, maxX: cx - 1.2, minZ: cz - 5, maxZ: cz + 5, minY: base - 1, maxY: base + 2.2, owner: 'landmark' });
        this.chest(loc, cx + 2.5, cz + 3.5, 0.2);
        this.tablet(loc, cx + 3.5, cz - 2.5, -0.5);
        break;
      }
    }
  }

  /** Every chest closed again (a new game or another save is being loaded). */
  resetChests() {
    for (const it of this.interactables) {
      if (it.kind !== 'chest' || !it.object) continue;
      it.object.traverse((o) => {
        if ((o as THREE.Sprite).isSprite) o.visible = true;
      });
      it.object.scale.y = 1;
    }
  }

  markChestOpened(id: string) {
    const it = this.interactables.find((i) => i.id === id);
    if (it?.object) {
      it.object.traverse((o) => {
        if ((o as THREE.Sprite).isSprite) o.visible = false;
      });
      it.object.rotation.x = 0;
      it.object.scale.y = 0.96;
    }
  }

  /** Light / extinguish a brazier (state lives in the save's counters). */
  setBrazierLit(i: number, lit: boolean) {
    const b = this.brazierFx[i];
    if (!b) return;
    b.lit = lit;
    b.flame.group.visible = lit;
    b.light.intensity = lit ? 22 : 0;
    const it = this.interactables.find((x) => x.id === `brazier_${i}`);
    if (it) it.label = lit ? '타오르는 흑요석 화로' : '흑요석 화로에 불 붙이기 (숯 2)';
    const all = this.brazierFx.every((x) => x.lit);
    if (this.sealMat) this.sealMat.emissiveIntensity = all ? 1.8 : 0.15 + 0.3 * this.brazierFx.filter((x) => x.lit).length;
    const seal = this.interactables.find((x) => x.id === 'crater_seal');
    if (seal) seal.label = all ? '봉인 깨뜨리기 (용암 거신)' : '봉인 살펴보기';
  }

  /** Light / douse the lighthouse lamp (state lives in the save's counters). */
  setLampLit(lit: boolean) {
    const l = this.lamp;
    if (!l) return;
    l.flame.group.visible = lit;
    l.light.intensity = lit ? 40 : 0;
    l.glass.emissiveIntensity = lit ? 1.6 : 0;
    l.beam.visible = lit;
    const it = this.interactables.find((x) => x.id === 'lighthouse_lamp');
    if (it) it.label = lit ? '타오르는 등대' : `등대에 불 밝히기 (숯 ${LIGHTHOUSE.cost})`;
  }

  get lampLit(): boolean {
    return !!this.lamp?.beam.visible;
  }

  braziersLit(): number {
    return this.brazierFx.filter((x) => x.lit).length;
  }

  update(dt: number) {
    this.time += dt;
    for (const f of this.flames) f.update(this.time);
    for (const m of this.lavaMats) m.emissiveIntensity = 1.4 + Math.sin(this.time * 1.7) * 0.35;
    for (const sp of this.smoke) {
      const ch = sp.userData.chimney as [number, number, number] | undefined;
      if (ch) {
        const k = (this.time * 0.12 + (sp.userData.phase as number)) % 1;
        sp.position.set(ch[0] + k * 1.5, ch[1] + k * 9, ch[2]);
        sp.scale.setScalar(1 + k * 4);
        (sp.material as THREE.SpriteMaterial).opacity = 0.35 * (1 - k);
        continue;
      }
      const k = (this.time * 0.04 + (sp.userData.phase as number)) % 1;
      sp.position.y = VOLCANO.floor + 4 + k * 40;
      sp.scale.setScalar(6 + k * 22);
      (sp.material as THREE.SpriteMaterial).opacity = 0.4 * (1 - k);
    }
    for (const p of this.pulses) p.mat.emissiveIntensity = p.base * (0.75 + 0.25 * Math.sin(this.time * p.speed));
    if (this.lamp?.beam.visible) this.lamp.beam.rotation.y = this.time * 0.6;
    if (this.moored) {
      this.moored.position.y = -0.15 + Math.sin(this.time * 1.2) * 0.08;
      this.moored.rotation.z = Math.sin(this.time * 0.9) * 0.025;
    }
    const crystal = this.group.getObjectByName('shrineCrystal');
    if (crystal) {
      crystal.rotation.y += dt * 0.8;
      crystal.position.y += Math.sin(this.time * 1.5) * 0.002;
    }
  }
}
