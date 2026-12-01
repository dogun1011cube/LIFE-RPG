import * as THREE from 'three';
import { CORAL_ISLE, WORLD } from '../config';
import { ringTexture } from '../world/textures';
import type { Game } from '../Game';

const WARN = 1.4; // seconds between the ripple and the strike
const RISE = 1.8;
const HIT_R = 3.2;

interface Attack {
  x: number;
  z: number;
  t: number;
  yaw: number;
  ring: THREE.Mesh;
  body: THREE.Group | null;
  struck: boolean;
}

/**
 * Sea serpents: at night in the open sea, a serpent rises where your boat is heading.
 * A dark ripple warns you; steer away before it breaks the surface.
 */
export class SeaSerpentSystem {
  private timer = 10;
  private attacks: Attack[] = [];
  private bodyGeo: THREE.TubeGeometry;
  private bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a3a, roughness: 0.4, metalness: 0.2, emissive: 0x0a2a2a, emissiveIntensity: 0.4 });
  private finMat = new THREE.MeshStandardMaterial({ color: 0x3a6a5a, roughness: 0.5 });
  private warned = false;
  // shared by every serpent (nothing is allocated per attack except the ring's own material)
  private finGeo = new THREE.ConeGeometry(0.22, 0.9, 4);
  private headGeo = new THREE.SphereGeometry(0.7, 10, 8);
  private eyeGeo = new THREE.SphereGeometry(0.1, 6, 4);
  private eyeMat = new THREE.MeshStandardMaterial({ color: 0xffe07a, emissive: 0xffc04a, emissiveIntensity: 1.5 });
  private ringGeo = new THREE.PlaneGeometry(8, 8);
  private ringMat = new THREE.MeshBasicMaterial({ map: ringTexture(), color: 0x2a6a6a, transparent: true, depthWrite: false, opacity: 0.85 });

  constructor(private game: Game) {
    // an arch of the serpent's body breaking the surface
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * 3.2, Math.sin(a) * 3.6, 0));
    }
    this.bodyGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.5, 8, false);
  }

  /** Open sea, far from every island. */
  private openSea(x: number, z: number): boolean {
    const T = this.game.terrain;
    // the relit lighthouse keeps serpents away from the coral isle's waters
    if ((this.game.state.counters['lighthouse:lit'] ?? 0) > 0 && Math.hypot(x - CORAL_ISLE.cx, z - CORAL_ISLE.cz) < 480) return false;
    if (T.islandOf(x, z) && T.heightAt(x, z) > -12) return false;
    for (const [dx, dz] of [
      [40, 0],
      [-40, 0],
      [0, 40],
      [0, -40],
    ])
      if (T.heightAt(x + dx, z + dz) > -10) return false;
    return true;
  }

  private remove(a: Attack) {
    this.game.scene.remove(a.ring);
    (a.ring.material as THREE.Material).dispose();
    if (a.body) this.game.scene.remove(a.body);
  }

  clear() {
    for (const a of this.attacks) this.remove(a);
    this.attacks = [];
    this.timer = 10;
  }

  /** Start an attack ahead of the boat (also used by tests). */
  strikeAhead() {
    const B = this.game.boats;
    const g = B.group.position;
    const yaw = B.group.rotation.y;
    const lead = B.speed * WARN;
    const x = g.x + Math.sin(yaw) * lead + (Math.random() - 0.5) * 3;
    const z = g.z + Math.cos(yaw) * lead + (Math.random() - 0.5) * 3;
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, WORLD.waterLevel + 0.05, z);
    ring.renderOrder = 2;
    this.game.scene.add(ring);
    this.attacks.push({ x, z, t: WARN, yaw: Math.random() * Math.PI, ring, body: null, struck: false });
    if (!this.warned) {
      this.warned = true;
      this.game.events.emit('banner', { title: '바다뱀', subtitle: '깊은 밤바다에 무언가 움직인다 · 물결이 이는 곳을 피하자', kind: 'boss' });
    }
    this.game.audio.play('slam', 0.25);
  }

  private makeBody(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    body.castShadow = true;
    g.add(body);
    for (let i = 2; i < 15; i += 2) {
      const a = (i / 16) * Math.PI;
      const fin = new THREE.Mesh(this.finGeo, this.finMat);
      fin.position.set(Math.cos(a) * 3.2, Math.sin(a) * 3.6 + 0.5, 0);
      fin.rotation.z = a - Math.PI / 2;
      g.add(fin);
    }
    const head = new THREE.Mesh(this.headGeo, this.bodyMat);
    head.scale.set(1, 0.8, 1.4);
    head.position.set(3.2, 0.2, 0);
    for (const zz of [-0.35, 0.35]) {
      const eye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
      eye.position.set(3.6, 0.45, zz);
      g.add(eye);
    }
    g.add(head);
    return g;
  }

  update(dt: number) {
    const game = this.game;
    const B = game.boats;
    // spawn while sailing the open sea at night
    if (B.onBoard && game.env.isNight && this.openSea(B.group.position.x, B.group.position.z)) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = 6 + Math.random() * 6;
        this.strikeAhead();
      }
    } else this.timer = Math.max(this.timer, 5);
    for (let i = this.attacks.length - 1; i >= 0; i--) {
      const a = this.attacks[i];
      a.t -= dt;
      (a.ring.material as THREE.MeshBasicMaterial).opacity = a.t > 0 ? 0.5 + 0.35 * Math.sin(a.t * 18) : Math.max(0, 0.8 + a.t);
      if (a.t <= 0 && !a.body) {
        a.body = this.makeBody();
        a.body.position.set(a.x, -4, a.z);
        a.body.rotation.y = a.yaw;
        game.scene.add(a.body);
        game.pirateShips.splash(a.x, a.z, 1.6);
        game.audio.play('slam', 0.7);
      }
      if (a.body) {
        const k = -a.t / RISE; // 0..1 over the rise
        a.body.position.y = WORLD.waterLevel - 4 + Math.sin(Math.min(1, k) * Math.PI) * 4.3;
        if (!a.struck && k > 0.3) {
          a.struck = true;
          const bp = B.group.position;
          const c = game.state.counters;
          if (B.placed && Math.hypot(bp.x - a.x, bp.z - a.z) < HIT_R) {
            c['serpent:hits'] = (c['serpent:hits'] ?? 0) + 1;
            if (B.onBoard) game.damagePlayer(26, new THREE.Vector3(a.x, 0, a.z), { knock: 0, unblockable: true });
            B.speed *= -0.3;
            game.cameraRig.shake(0.5);
            game.events.emit('notify', { text: '바다뱀이 배를 덮쳤다!', kind: 'warn' });
          } else {
            c['serpent:dodged'] = (c['serpent:dodged'] ?? 0) + 1;
            game.quests.check();
          }
        }
        if (k >= 1) {
          this.remove(a);
          this.attacks.splice(i, 1);
        }
      }
    }
  }
}
