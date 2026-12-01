import * as THREE from 'three';

/**
 * Free an object's GPU geometry and materials once it leaves the scene for good.
 * Textures stay (they are cached and shared); sprites keep their shared quad geometry.
 * Pass keepGeometry for objects built from shared geometry (only their materials are their own).
 */
export function disposeObject(o: THREE.Object3D, keepGeometry = false) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh && !(c as THREE.Sprite).isSprite) return;
    if (m.isMesh && !keepGeometry) m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const x of mats) x?.dispose();
  });
}
