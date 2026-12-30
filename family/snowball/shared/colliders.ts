/**
 * Collision shapes and the two questions the game asks of them:
 *   1. "I'm a player standing here; push me out of anything solid."
 *   2. "I'm a snowball moving from A to B; what do I hit first?"
 */
import { ARENA, PLAYER } from './config.ts';
import type { Vec3 } from './math.ts';

/** Upright cylinder: trees, snowmen, lamp posts. */
export interface Cylinder {
  kind: 'cylinder';
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}

/**
 * Rotated box standing on the ground, optionally with a gabled roof whose ridge
 * runs along the box's local Z axis.
 */
export interface Block {
  kind: 'block';
  x: number;
  z: number;
  /** Rotation about Y, same convention as Three.js `rotation.y`. */
  rot: number;
  /** Half extents along local X and Z. */
  hx: number;
  hz: number;
  height: number;
  /** Extra height of the roof ridge above `height`. 0 for a plain box. */
  roof: number;
}

export type Collider = Cylinder | Block;

export interface SweepHit {
  /** Fraction of the way from start to end at which contact happens. */
  t: number;
  point: Vec3;
}

// ---------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------

/**
 * Pushes a circle out of every collider it overlaps and keeps it inside the
 * arena. Mutates and returns `pos`.
 */
export function resolveCircle<T extends { x: number; z: number }>(
  pos: T,
  radius: number,
  colliders: readonly Collider[],
): T {
  // A couple of passes settles the case of being wedged between two obstacles.
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const c of colliders) {
      if (c.kind === 'cylinder') {
        if (c.y0 >= PLAYER.height) continue;
        moved = pushOutOfCylinder(pos, radius, c) || moved;
      } else {
        moved = pushOutOfBlock(pos, radius, c) || moved;
      }
    }
    const limit = ARENA.size / 2 - radius;
    if (Math.abs(pos.x) > limit) pos.x = Math.sign(pos.x) * limit;
    if (Math.abs(pos.z) > limit) pos.z = Math.sign(pos.z) * limit;
    if (!moved) break;
  }
  return pos;
}

function pushOutOfCylinder(pos: { x: number; z: number }, radius: number, c: Cylinder): boolean {
  const dx = pos.x - c.x;
  const dz = pos.z - c.z;
  const reach = radius + c.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= reach * reach) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-6) {
    pos.x += reach;
    return true;
  }
  pos.x = c.x + (dx / d) * reach;
  pos.z = c.z + (dz / d) * reach;
  return true;
}

function pushOutOfBlock(pos: { x: number; z: number }, radius: number, b: Block): boolean {
  const cos = Math.cos(b.rot);
  const sin = Math.sin(b.rot);
  const dx = pos.x - b.x;
  const dz = pos.z - b.z;
  // World to local.
  let lx = dx * cos - dz * sin;
  let lz = dx * sin + dz * cos;

  const cx = Math.max(-b.hx, Math.min(b.hx, lx));
  const cz = Math.max(-b.hz, Math.min(b.hz, lz));
  const ox = lx - cx;
  const oz = lz - cz;
  const d2 = ox * ox + oz * oz;
  if (d2 >= radius * radius) return false;

  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    lx = cx + (ox / d) * radius;
    lz = cz + (oz / d) * radius;
  } else {
    // Centre is inside the box: leave through the nearest face.
    const px = b.hx - Math.abs(lx);
    const pz = b.hz - Math.abs(lz);
    if (px < pz) lx = (lx < 0 ? -1 : 1) * (b.hx + radius);
    else lz = (lz < 0 ? -1 : 1) * (b.hz + radius);
  }
  // Local to world.
  pos.x = b.x + lx * cos + lz * sin;
  pos.z = b.z - lx * sin + lz * cos;
  return true;
}

/** True if a circle at (x, z) touches nothing solid and is inside the arena. */
export function isFree(x: number, z: number, radius: number, colliders: readonly Collider[]): boolean {
  const pos = { x, z };
  resolveCircle(pos, radius, colliders);
  return Math.abs(pos.x - x) < 1e-6 && Math.abs(pos.z - z) < 1e-6;
}

// ---------------------------------------------------------------------------
// Snowballs
// ---------------------------------------------------------------------------

/** First contact of a sphere moving in a straight line from `a` to `b`. */
export function sweepColliders(
  a: Vec3,
  b: Vec3,
  radius: number,
  colliders: readonly Collider[],
): SweepHit | null {
  let best = Infinity;
  for (const c of colliders) {
    const t = c.kind === 'cylinder' ? sweepCylinder(a, b, radius, c) : sweepBlock(a, b, radius, c);
    if (t !== null && t < best) best = t;
  }
  return best <= 1 ? hitAt(a, b, best) : null;
}

/** First contact with the ground plane at y = 0. */
export function sweepGround(a: Vec3, b: Vec3, radius: number): SweepHit | null {
  if (b.y > radius) return null;
  if (a.y <= radius) return hitAt(a, b, 0);
  return hitAt(a, b, (a.y - radius) / (a.y - b.y));
}

function hitAt(a: Vec3, b: Vec3, t: number): SweepHit {
  return {
    t,
    point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t },
  };
}

/** Returns the entry fraction in [0, 1], or null if the sweep misses. */
export function sweepCylinder(a: Vec3, b: Vec3, radius: number, c: Cylinder): number | null {
  const r = c.r + radius;
  const y0 = c.y0 - radius;
  const y1 = c.y1 + radius;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const ox = a.x - c.x;
  const oz = a.z - c.z;

  let enter = 0;
  let exit = 1;

  // Horizontal extent: circle.
  const qa = dx * dx + dz * dz;
  const qb = ox * dx + oz * dz;
  const qc = ox * ox + oz * oz - r * r;
  if (qa < 1e-12) {
    if (qc > 0) return null;
  } else {
    const disc = qb * qb - qa * qc;
    if (disc < 0) return null;
    const root = Math.sqrt(disc);
    enter = Math.max(enter, (-qb - root) / qa);
    exit = Math.min(exit, (-qb + root) / qa);
  }

  // Vertical extent: slab.
  if (Math.abs(dy) < 1e-12) {
    if (a.y < y0 || a.y > y1) return null;
  } else {
    const t0 = (y0 - a.y) / dy;
    const t1 = (y1 - a.y) / dy;
    enter = Math.max(enter, Math.min(t0, t1));
    exit = Math.min(exit, Math.max(t0, t1));
  }
  return enter <= exit ? enter : null;
}

/** Clips the sweep against the block's faces, each pushed out by `radius`. */
export function sweepBlock(a: Vec3, b: Vec3, radius: number, block: Block): number | null {
  const cos = Math.cos(block.rot);
  const sin = Math.sin(block.rot);
  const ax = (a.x - block.x) * cos - (a.z - block.z) * sin;
  const az = (a.x - block.x) * sin + (a.z - block.z) * cos;
  const dx = (b.x - a.x) * cos - (b.z - a.z) * sin;
  const dz = (b.x - a.x) * sin + (b.z - a.z) * cos;
  const dy = b.y - a.y;

  let enter = 0;
  let exit = 1;
  /** Half-space n·p <= d. Returns false once the sweep is known to miss. */
  const clip = (nx: number, ny: number, nz: number, d: number): boolean => {
    const start = nx * ax + ny * a.y + nz * az - (d + radius);
    const speed = nx * dx + ny * dy + nz * dz;
    if (Math.abs(speed) < 1e-12) return start <= 0;
    const t = -start / speed;
    if (speed < 0) enter = Math.max(enter, t);
    else exit = Math.min(exit, t);
    return enter <= exit;
  };

  if (!clip(1, 0, 0, block.hx) || !clip(-1, 0, 0, block.hx)) return null;
  if (!clip(0, 0, 1, block.hz) || !clip(0, 0, -1, block.hz)) return null;
  if (block.roof > 0) {
    // Two slopes meeting at the ridge.
    const len = Math.hypot(block.roof, block.hx);
    const nx = block.roof / len;
    const ny = block.hx / len;
    const d = ny * (block.height + block.roof);
    if (!clip(nx, ny, 0, d) || !clip(-nx, ny, 0, d)) return null;
  } else if (!clip(0, 1, 0, block.height)) {
    return null;
  }
  return enter;
}
