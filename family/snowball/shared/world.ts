/**
 * The village layout. The server collides against it and clients draw it, so
 * anything solid belongs here. Purely decorative scenery (mountains, the forest
 * outside the arena) lives in the client.
 *
 * Positions are for a 50 m arena and scale with ARENA.size; object sizes don't.
 */
import { ARENA } from './config.ts';
import type { Block, Collider, Cylinder } from './colliders.ts';

export interface House {
  x: number;
  z: number;
  /** Rotation about Y. The front door faces local +Z. */
  rot: number;
  width: number;
  depth: number;
  wallHeight: number;
  roofHeight: number;
  wall: number;
  door: number;
}

export interface Pine {
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** Straight run of picket fence centred on (x, z), along local X. */
export interface Fence {
  x: number;
  z: number;
  rot: number;
  length: number;
}

export interface Snowbank {
  x: number;
  z: number;
  rot: number;
  length: number;
  thickness: number;
  height: number;
}

export interface Present {
  x: number;
  z: number;
  rot: number;
  size: number;
  height: number;
  paper: number;
  ribbon: number;
}

export interface Snowman {
  x: number;
  z: number;
  rot: number;
  scarf: number;
}

export interface Streetlight {
  x: number;
  z: number;
}

export interface World {
  tree: Pine;
  houses: House[];
  pines: Pine[];
  fences: Fence[];
  snowbanks: Snowbank[];
  presents: Present[];
  snowmen: Snowman[];
  streetlights: Streetlight[];
}

export const FENCE = { height: 0.95, thickness: 0.16 };
export const SNOWMAN = { radius: 0.62, height: 2.05 };
export const STREETLIGHT = { radius: 0.14, height: 3.4 };

const S = ARENA.size / 50;

/** Rotation that turns an object's front (+Z) toward the town square. */
const facingCentre = (x: number, z: number) => Math.atan2(-x, -z);

const house = (
  x: number,
  z: number,
  turn: number,
  [width, depth, wallHeight, roofHeight]: [number, number, number, number],
  wall: number,
  door: number,
): House => ({
  x: x * S,
  z: z * S,
  rot: facingCentre(x, z) + turn,
  width,
  depth,
  wallHeight,
  roofHeight,
  wall,
  door,
});

const pine = (x: number, z: number, radius: number, height: number): Pine => ({
  x: x * S,
  z: z * S,
  radius,
  height,
});

const fence = (x: number, z: number, rot: number, length: number): Fence => ({
  x: x * S,
  z: z * S,
  rot,
  length,
});

const bank = (x: number, z: number, length: number, height: number, turn = 0): Snowbank => ({
  x: x * S,
  z: z * S,
  rot: facingCentre(x, z) + turn,
  length,
  thickness: 1.1,
  height,
});

const present = (
  x: number,
  z: number,
  rot: number,
  size: number,
  height: number,
  paper: number,
  ribbon: number,
): Present => ({ x: x * S, z: z * S, rot, size, height, paper, ribbon });

const snowman = (x: number, z: number, scarf: number): Snowman => ({
  x: x * S,
  z: z * S,
  rot: facingCentre(x, z),
  scarf,
});

const light = (x: number, z: number): Streetlight => ({ x: x * S, z: z * S });

export const WORLD: World = {
  tree: pine(0, 0, 2.7, 10),

  houses: [
    house(-13.5, -12.5, 0.12, [5.6, 5, 2.7, 2.9], 0xc8553d, 0x2f6b4f),
    house(0.5, -17, -0.05, [6.4, 4.8, 2.9, 3.2], 0xe9c46a, 0xa83232),
    house(13.5, -13, -0.15, [5.2, 5.2, 2.6, 2.8], 0x5b8e7d, 0x8c3b2a),
    house(17.5, 1, 0.08, [6, 4.8, 2.8, 3], 0xd98f6c, 0x355c7d),
    house(13, 13.5, 0.1, [5.4, 5, 2.7, 3.1], 0x7a9cc6, 0xa83232),
    house(-1, 17.5, 0.06, [6.2, 5, 2.8, 2.8], 0xb5656b, 0x2f6b4f),
    house(-13.5, 13, -0.1, [5.4, 5.2, 2.8, 3], 0xf0d9b5, 0x355c7d),
    house(-17.5, 0, -0.06, [5.8, 4.8, 2.6, 3.1], 0x8f7ab8, 0xc08a2e),
  ],

  pines: [
    // Between the houses.
    pine(-7.5, -14.5, 1.3, 4.6),
    pine(7.4, -16.4, 1.3, 5),
    pine(16.8, -6.8, 1.2, 4.2),
    pine(16.2, 8, 1.35, 4.8),
    pine(6.2, 16, 1.25, 4.5),
    pine(-7.8, 16.4, 1.3, 5),
    pine(-17, 7.2, 1.2, 4.4),
    pine(-16.6, -6.6, 1.35, 5),
    // Around the square.
    pine(-9.6, -5.4, 0.95, 3.2),
    pine(9.8, 5.2, 0.95, 3.2),
    pine(5.6, -9.8, 0.9, 3),
    pine(-5.4, 10, 0.9, 3),
    // Outer corners.
    pine(-20.8, -20.6, 1.6, 6),
    pine(-16.4, -21.6, 1.1, 4.2),
    pine(-22, -15.4, 1.2, 4.6),
    pine(20.8, -20.6, 1.6, 6.2),
    pine(22, -15.4, 1.1, 4.4),
    pine(16.2, -21.4, 1.2, 4.4),
    pine(20.8, 20.8, 1.6, 6),
    pine(16.2, 21.4, 1.2, 4.6),
    pine(22, 16, 1.1, 4.2),
    pine(-20.8, 20.8, 1.6, 6.2),
    pine(-22, 15.8, 1.2, 4.6),
    pine(-16, 21.4, 1.1, 4.2),
    // Along the edges.
    pine(-9, -21.8, 1.1, 4),
    pine(9.5, -21.6, 1.2, 4.2),
    pine(22, -6, 1.1, 4),
    pine(22.2, 9, 1.2, 4.4),
    pine(8, 22, 1.1, 4),
    pine(-9.4, 21.8, 1.2, 4.2),
    pine(-22.3, 7, 1.1, 4),
    pine(-22, -7.4, 1.2, 4.4),
  ],

  fences: [
    fence(-8.4, -9.8, 0.8, 2.8),
    fence(8.4, -9.6, -0.8, 2.8),
    fence(8.4, 10, 0.8, 2.8),
    fence(-8.4, 9.8, -0.8, 2.8),
    fence(-20.8, 3.6, 0, 3),
    fence(20.8, -3, 0, 3),
    fence(4.6, 20.6, Math.PI / 2, 3),
    fence(-4.8, -20.6, Math.PI / 2, 3),
  ],

  snowbanks: [
    bank(-6.2, -6.4, 3, 1.25),
    bank(6.6, -6, 3, 1.25),
    bank(6.2, 6.4, 3, 1.25),
    bank(-6.6, 6, 3, 1.25),
    bank(0.4, -10.4, 3.4, 1.7),
    bank(11, 0.4, 3.4, 1.7),
    bank(-0.4, 10.8, 3.4, 1.7),
    bank(-11, -0.4, 3.4, 1.7),
    bank(-20.5, -10.6, 2.8, 1.5, 0.6),
    bank(20.4, -10.8, 2.8, 1.5, -0.6),
    bank(20.2, 12, 2.8, 1.5, 0.6),
    bank(-20.2, 11.8, 2.8, 1.5, -0.6),
  ],

  presents: [
    present(4.4, -2.6, 0.3, 1.2, 1.1, 0xd62839, 0xffe066),
    present(5.5, -1.7, 0.9, 0.8, 0.7, 0x2a9d8f, 0xffffff),
    present(-4.6, 2.4, -0.2, 1.2, 1.2, 0x3d5a98, 0xffd166),
    present(-3.6, 3.6, 0.5, 0.85, 0.75, 0xe76f51, 0xffffff),
    present(-18, -17, 0.4, 1.3, 1.3, 0x7b2cbf, 0xffe066),
    present(17.8, -17.4, 0.7, 1.3, 1.3, 0x2a9d8f, 0xd62839),
    present(17.2, 17.6, 0.2, 1.3, 1.3, 0xd62839, 0xffffff),
    present(-17.6, 17, 0.9, 1.3, 1.3, 0x3a86ff, 0xffe066),
  ],

  snowmen: [
    snowman(-2.6, -6.6, 0xd62839),
    snowman(6.9, 2.6, 0x2a9d8f),
    snowman(2.4, 7, 0x3a86ff),
    snowman(-7, -2.2, 0xf4a261),
    snowman(12.8, -7, 0xd62839),
    snowman(-12.8, 7, 0x9d4edd),
  ],

  streetlights: [
    light(-4.4, -9),
    light(5, 9.2),
    light(9.2, -4.2),
    light(-9.2, 4.4),
    light(-11.6, -7.6),
    light(11.8, 8),
    light(5.6, -13),
    light(-5.6, 13),
  ],
};

/** A cone approximated by a stack of cylinders. */
function coneColliders(p: Pine, slices: number): Cylinder[] {
  return Array.from({ length: slices }, (_, i) => ({
    kind: 'cylinder' as const,
    x: p.x,
    z: p.z,
    r: p.radius * (1 - (i + 0.35) / slices),
    y0: (p.height * i) / slices,
    y1: (p.height * (i + 1)) / slices,
  }));
}

const block = (
  o: { x: number; z: number; rot: number },
  width: number,
  depth: number,
  height: number,
  roof = 0,
): Block => ({
  kind: 'block',
  x: o.x,
  z: o.z,
  rot: o.rot,
  hx: width / 2,
  hz: depth / 2,
  height,
  roof,
});

export function buildColliders(world: World): Collider[] {
  const half = ARENA.size / 2;
  const wall = { thickness: 1.4, height: ARENA.wallHeight };
  const edge = half + wall.thickness / 2;
  const span = ARENA.size + wall.thickness * 2;

  return [
    ...coneColliders(world.tree, 6),
    ...world.houses.map((h) => block(h, h.width, h.depth, h.wallHeight, h.roofHeight)),
    ...world.pines.flatMap((p) => coneColliders(p, 4)),
    ...world.fences.map((f) => block(f, f.length, FENCE.thickness, FENCE.height)),
    ...world.snowbanks.map((b) => block(b, b.length, b.thickness, b.height)),
    ...world.presents.map((p) => block(p, p.size, p.size, p.height)),
    ...world.snowmen.map(
      (s): Cylinder => ({
        kind: 'cylinder',
        x: s.x,
        z: s.z,
        r: SNOWMAN.radius,
        y0: 0,
        y1: SNOWMAN.height,
      }),
    ),
    ...world.streetlights.map(
      (l): Cylinder => ({
        kind: 'cylinder',
        x: l.x,
        z: l.z,
        r: STREETLIGHT.radius,
        y0: 0,
        y1: STREETLIGHT.height,
      }),
    ),
    // Snow wall around the edge. Players are stopped by resolveCircle; this is
    // here so that snowballs burst against it.
    block({ x: 0, z: -edge, rot: 0 }, span, wall.thickness, wall.height),
    block({ x: 0, z: edge, rot: 0 }, span, wall.thickness, wall.height),
    block({ x: -edge, z: 0, rot: 0 }, wall.thickness, span, wall.height),
    block({ x: edge, z: 0, rot: 0 }, wall.thickness, span, wall.height),
  ];
}

export const COLLIDERS: readonly Collider[] = buildColliders(WORLD);

// -- Practice area -----------------------------------------------------------

/** Evenly spaced positions around the practice area. */
const around = (count: number, radius: number) =>
  Array.from({ length: count }, (_, i) => {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    return { x: Math.sin(a) * radius, z: Math.cos(a) * radius, i };
  });

/** A clearing in the woods where new players learn the controls alone. */
export const PRACTICE: World = {
  tree: pine(-3.5, -9.5, 2.1, 7.5),
  houses: [house(-9, -4.5, 0.3, [5, 4.6, 2.6, 2.8], 0xc8553d, 0x2f6b4f)],
  // A wall of trees with no gap wide enough to walk through.
  pines: around(26, 14).map(({ x, z, i }) => pine(x, z, 1.5 + (i % 3) * 0.12, 4.6 + ((i * 7) % 5) * 0.5)),
  fences: [fence(5.2, 6.6, -0.75, 2.8), fence(-5.4, 5.6, 0.75, 2.8), fence(2.2, -9.4, 0.2, 2.8)],
  snowbanks: [bank(-8.6, 3, 3, 1.25), bank(9.8, 0.6, 3, 1.25)],
  presents: [
    present(-5.6, -7.6, 0.4, 1.2, 1.1, 0x2a9d8f, 0xffffff),
    present(-1.5, -7.2, 0.9, 0.9, 0.8, 0x3a86ff, 0xffe066),
    present(-0.7, -8.3, 0.2, 1.2, 1.2, 0xd62839, 0xffffff),
  ],
  // The one to hit. Off to one side, so that finding it takes a turn.
  snowmen: [snowman(6.2, -4.2, 0xd62839)],
  streetlights: [light(3.4, -6.6), light(-4.4, -0.6), light(4.6, 3.2)],
};

export const PRACTICE_COLLIDERS: readonly Collider[] = buildColliders(PRACTICE);

/** Where the lessons take place. The player starts out looking along -Z. */
export const LESSON = {
  start: { x: 0, z: 6.5 * S, yaw: 0 },
  /** The glowing present to walk to, and how close counts as reaching it. */
  present: { x: 0, z: -0.5 * S, reach: 1.5 },
  snowman: PRACTICE.snowmen[0]!,
};
