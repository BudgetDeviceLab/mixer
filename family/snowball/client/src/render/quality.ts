/** Rendering settings. The television gets the nice version, phones the fast one. */
export interface Quality {
  /** Upper limit on device pixels per CSS pixel. */
  maxPixelRatio: number;
  antialias: boolean;
  shadowMapSize: number; // 0 turns shadows off
  /** Real lights at the streetlights, in addition to the painted-on glow. */
  pointLights: number;
  /** Multiplies the number of segments in curved shapes. */
  detail: number;
  groundTexture: number;
  forestTrees: number;
  snowflakes: number;
  burstParticles: number;
  snowballTrails: boolean;
  /** Snowballs are drawn larger than life on TV so they show from the sofa. */
  snowballScale: number;
}

export const QUALITY: Record<'host' | 'phone', Quality> = {
  host: {
    maxPixelRatio: 2,
    antialias: true,
    shadowMapSize: 2048,
    pointLights: 6,
    detail: 1.5,
    groundTexture: 2048,
    forestTrees: 260,
    snowflakes: 2600,
    burstParticles: 500,
    snowballTrails: true,
    snowballScale: 1.7,
  },
  phone: {
    maxPixelRatio: 1.75,
    antialias: true,
    shadowMapSize: 0,
    pointLights: 0,
    detail: 1,
    groundTexture: 1024,
    forestTrees: 130,
    snowflakes: 700,
    burstParticles: 200,
    snowballTrails: false,
    snowballScale: 1.15,
  },
};
