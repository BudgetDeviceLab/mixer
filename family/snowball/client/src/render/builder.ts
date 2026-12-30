/**
 * Combines many simple shapes into a few meshes by baking each shape's colour
 * into its vertices. The entire village draws in a handful of calls this way,
 * which matters far more on phones than the number of triangles does.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface PartOptions {
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  /** Faceted low-poly shading instead of smooth. */
  flat?: boolean;
  /**
   * Draw at full brightness, for lamps and windows. 'steady' never changes;
   * numbered groups blink in turn.
   */
  glow?: Glow;
}

export type Glow = 'steady' | 0 | 1 | 2;

export class Builder {
  private readonly solid: THREE.BufferGeometry[] = [];
  private readonly glowing = new Map<Glow, THREE.BufferGeometry[]>();
  private origin = new THREE.Matrix4();
  readonly detail: number;

  constructor(detail = 1) {
    this.detail = detail;
  }

  /** Positions subsequent parts relative to a spot in the world. */
  at(x: number, z: number, rot = 0, y = 0): this {
    this.origin.makeRotationY(rot).setPosition(x, y, z);
    return this;
  }

  /** Scales a segment count for the current quality level. */
  segments(n: number): number {
    return Math.max(4, Math.round(n * this.detail));
  }

  add(source: THREE.BufferGeometry, x: number, y: number, z: number, color: number, o: PartOptions = {}): this {
    // Merging needs every geometry to have the same layout.
    const g = source.index ? source.toNonIndexed() : source.clone();
    source.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    g.clearGroups();
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1),
    );
    g.applyMatrix4(local.premultiply(this.origin));
    if (o.flat || !g.attributes.normal) g.computeVertexNormals();

    const c = new THREE.Color(color);
    const count = g.attributes.position!.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    if (o.glow === undefined) {
      this.solid.push(g);
    } else {
      const group = this.glowing.get(o.glow) ?? [];
      group.push(g);
      this.glowing.set(o.glow, group);
    }
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, o?: PartOptions): this {
    return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, color, o);
  }

  roundBox(
    w: number, h: number, d: number, r: number,
    x: number, y: number, z: number, color: number, o?: PartOptions,
  ): this {
    const radius = Math.min(r, w / 2, h / 2, d / 2) * 0.999;
    return this.add(new RoundedBoxGeometry(w, h, d, this.detail > 1 ? 3 : 2, radius), x, y, z, color, o);
  }

  ball(r: number, x: number, y: number, z: number, color: number, o?: PartOptions, segments = 12): this {
    const n = this.segments(segments);
    return this.add(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), x, y, z, color, o);
  }

  tube(
    top: number, bottom: number, h: number,
    x: number, y: number, z: number, color: number, o?: PartOptions, segments = 10,
  ): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, this.segments(segments)), x, y, z, color, o);
  }

  cone(r: number, h: number, x: number, y: number, z: number, color: number, o?: PartOptions, segments = 10): this {
    return this.add(new THREE.ConeGeometry(r, h, this.segments(segments)), x, y, z, color, o);
  }

  ring(r: number, thickness: number, x: number, y: number, z: number, color: number, o?: PartOptions): this {
    return this.add(
      new THREE.TorusGeometry(r, thickness, this.segments(6), this.segments(16)), x, y, z, color, o,
    );
  }

  /** All the ordinary parts as one geometry. */
  buildSolid(): THREE.BufferGeometry {
    return merge(this.solid);
  }

  /** The glowing parts, one geometry per blink group. */
  buildGlowing(): [Glow, THREE.BufferGeometry][] {
    return [...this.glowing].map(([group, parts]) => [group, merge(parts)]);
  }
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) return new THREE.BufferGeometry();
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  parts.length = 0;
  return merged;
}
