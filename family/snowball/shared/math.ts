export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const TAU = Math.PI * 2;

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Wraps an angle to (-π, π]. */
export function wrapAngle(a: number): number {
  const wrapped = (((a + Math.PI) % TAU) + TAU) % TAU;
  return wrapped - Math.PI;
}

export const lerpAngle = (a: number, b: number, t: number) => a + wrapAngle(b - a) * t;

export const round = (v: number, places: number) => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

/**
 * Yaw convention (matches a Three.js camera): yaw 0 looks along -Z and positive
 * yaw turns left.
 */
export const forwardX = (yaw: number) => -Math.sin(yaw);
export const forwardZ = (yaw: number) => -Math.cos(yaw);

/** Yaw needed to look along the direction (dx, dz). */
export const yawToward = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** Small deterministic random generator, for decoration that must match everywhere. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
