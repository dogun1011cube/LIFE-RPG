import * as THREE from 'three';
import { boxGeo, clothTexture, pirateFlagTexture, woodTexture } from '../world/textures';

export interface PirateShipModel {
  group: THREE.Group;
  /** sails (billow with speed) */
  sails: THREE.Mesh[];
  /** cannon muzzle positions in ship space, port (x < 0) and starboard (x > 0) */
  muzzles: THREE.Vector3[];
}

/** A two-masted pirate ship: dark hull, black sails with a skull, cannons along both sides. ~16 m long. */
export function buildPirateShip(): PirateShipModel {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture('#3e2a1c'), roughness: 0.85 });
  const deckWood = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture('#6a4a2e'), roughness: 0.85 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x8a1a1a, roughness: 0.7 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.45, metalness: 0.6 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: clothTexture('#26232a'), roughness: 0.95, side: THREE.DoubleSide });
  const flagMat = new THREE.MeshStandardMaterial({ map: pirateFlagTexture(), roughness: 0.9, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(boxGeo(4.8, 2.6, 16, 2), wood);
  const hp = hull.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const z = hp.getZ(i);
    const y = hp.getY(i);
    const taper = z > 3.5 ? 1 - (z - 3.5) / 5.5 : z < -6 ? 1 - (-6 - z) / 7 : 1;
    hp.setX(i, hp.getX(i) * Math.max(0.12, taper) * (y < 0 ? 0.68 : 1));
  }
  hull.geometry.computeVertexNormals();
  hull.position.y = 0.4;
  const deck = new THREE.Mesh(boxGeo(4.1, 0.2, 11.5, 2), deckWood);
  deck.position.set(0, 1.65, -0.6);
  const stripe = new THREE.Mesh(boxGeo(4.85, 0.32, 10.5, 1), trim);
  stripe.position.set(0, 1.25, -0.6);
  const quarter = new THREE.Mesh(boxGeo(3.8, 1.8, 3, 2), wood);
  quarter.position.set(0, 2.5, -5.6);
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5, 6), wood);
  bowsprit.rotation.x = Math.PI / 2 - 0.35;
  bowsprit.position.set(0, 2.4, 9.4);
  group.add(hull, deck, stripe, quarter, bowsprit);
  const sails: THREE.Mesh[] = [];
  for (const [z, h] of [
    [2.4, 11],
    [-2.2, 9],
  ] as const) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, h, 7), wood);
    mast.position.set(0, 1.7 + h / 2, z);
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.6, 5), wood);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, 1.7 + h * 0.86, z);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.2, h * 0.58, 1, 4), sailMat);
    sail.position.set(0, 1.7 + h * 0.56, z + 0.25);
    const skull = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), flagMat);
    skull.position.set(0, 1.7 + h * 0.56, z + 0.3);
    group.add(mast, yard, sail, skull);
    sails.push(sail, skull);
  }
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), flagMat);
  flag.position.set(0.8, 13.6, 2.4);
  flag.rotation.y = Math.PI / 2;
  group.add(flag);
  // three cannons per side
  const muzzles: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-2.5, 0.5, 3.5]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.3, 8), iron);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(side * 2.55, 1.15, z);
      group.add(barrel);
      muzzles.push(new THREE.Vector3(side * 3.2, 1.15, z));
    }
  }
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffa040, emissiveIntensity: 1.8 }));
  lantern.position.set(0, 3.8, -7.2);
  group.add(lantern);
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, sails, muzzles };
}
