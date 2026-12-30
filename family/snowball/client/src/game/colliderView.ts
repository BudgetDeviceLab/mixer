/** Wireframes of every collision shape, for checking they match the scenery. */
import * as THREE from 'three';
import type { Collider } from '../../../shared/colliders.ts';

export function createColliderView(colliders: readonly Collider[]): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: 0xff2bd6, fog: false });
  for (const c of colliders) {
    let shape: THREE.BufferGeometry;
    if (c.kind === 'cylinder') {
      shape = new THREE.CylinderGeometry(c.r, c.r, c.y1 - c.y0, 14).translate(0, (c.y0 + c.y1) / 2, 0);
    } else {
      const outline = new THREE.Shape([
        new THREE.Vector2(-c.hx, 0),
        new THREE.Vector2(c.hx, 0),
        new THREE.Vector2(c.hx, c.height),
        new THREE.Vector2(0, c.height + c.roof),
        new THREE.Vector2(-c.hx, c.height),
      ]);
      shape = new THREE.ExtrudeGeometry(outline, { depth: c.hz * 2, bevelEnabled: false }).translate(0, 0, -c.hz);
    }
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(shape, 20), material);
    lines.position.set(c.x, 0, c.z);
    if (c.kind === 'block') lines.rotation.y = c.rot;
    group.add(lines);
  }
  return group;
}
