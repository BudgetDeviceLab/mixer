/** Draws the places described in shared/world.ts, plus the scenery beyond them. */
import * as THREE from 'three';
import { ARENA } from '../../../shared/config.ts';
import { seededRandom, TAU } from '../../../shared/math.ts';
import type { Collider } from '../../../shared/colliders.ts';
import {
  FENCE,
  SNOWMAN,
  STREETLIGHT,
  type Fence,
  type House,
  type Pine,
  type Present,
  type Snowbank,
  type Snowman,
  type Streetlight,
  type World,
} from '../../../shared/world.ts';
import { Builder, type Glow } from './builder.ts';
import type { Quality } from './quality.ts';
import { glowSprite } from './sky.ts';
import { colorTexture, css, drawCanvas, softCircle } from './textures.ts';

const SNOW = 0xf4f8ff;
const SNOW_SHADE = 0xdfe9fb;
const TIMBER = 0x6b4530;
const WINDOW = 0xffcf70;
const BULBS = [0xff4d4d, 0x4dff88, 0xffd84d, 0x5cb8ff, 0xff7be0];

export interface Scenery {
  group: THREE.Group;
  /** Real lights, in addition to the painted-on glow. */
  lamps: THREE.PointLight[];
  update(time: number): void;
  dispose(): void;
}

/** Everything inside the snow wall. */
export function createScenery(world: World, colliders: readonly Collider[], quality: Quality): Scenery {
  const group = new THREE.Group();
  const b = new Builder(quality.detail);

  buildTree(b, world.tree);
  world.houses.forEach((h) => buildHouse(b, h));
  world.pines.forEach((p, i) => buildPine(b, p, i));
  world.fences.forEach((f) => buildFence(b, f));
  world.snowbanks.forEach((s) => buildSnowbank(b, s));
  world.presents.forEach((p) => buildPresent(b, p));
  world.snowmen.forEach((s) => buildSnowman(b, s));
  world.streetlights.forEach((l) => buildStreetlight(b, l));

  const solid = new THREE.Mesh(
    b.buildSolid(),
    quality.shadowMapSize > 0
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
      : new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  solid.castShadow = solid.receiveShadow = true;
  group.add(solid);

  const blinking: { material: THREE.MeshBasicMaterial; group: Glow }[] = [];
  for (const [glow, geometry] of b.buildGlowing()) {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    group.add(new THREE.Mesh(geometry, material));
    if (glow !== 'steady') blinking.push({ material, group: glow });
  }

  for (const l of world.streetlights) {
    const halo = glowSprite(0xffc46b, 2.6, 0.55);
    halo.position.set(l.x, STREETLIGHT.height - 0.35, l.z);
    group.add(halo);
  }
  const star = glowSprite(0xffe08a, 6, 0.8);
  star.position.set(world.tree.x, world.tree.height + 0.35, world.tree.z);
  group.add(star);

  const lamps = world.streetlights.slice(0, quality.pointLights).map((l) => {
    const lamp = new THREE.PointLight(0xffb45e, 26, 11, 1.8);
    lamp.position.set(l.x, STREETLIGHT.height - 0.4, l.z);
    group.add(lamp);
    return lamp;
  });

  group.add(createGround(world, colliders, quality));
  holdStill(group);

  return {
    group,
    lamps,
    update(time) {
      for (const { material, group: g } of blinking) {
        const wave = Math.sin(time * 2.2 + Number(g) * (TAU / 3));
        material.color.setScalar(0.55 + 0.6 * Math.max(0, wave));
      }
      star.material.opacity = 0.7 + 0.15 * Math.sin(time * 1.7);
    },
    dispose() {
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
    },
  };
}

/** None of this moves, so don't recompute its placement every frame. */
function holdStill(group: THREE.Group): void {
  group.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
}

// -- Trees -------------------------------------------------------------------

/** One skirt of branches: a cone whose hem zigzags and droops. */
function branches(radius: number, height: number, points: number): THREE.BufferGeometry {
  const v: number[] = [];
  const n = points * 2;
  const rim = (i: number) => {
    const a = (i / n) * TAU;
    const out = i % 2 === 0;
    const r = radius * (out ? 1 : 0.76);
    return [Math.cos(a) * r, out ? 0 : height * 0.1, Math.sin(a) * r] as const;
  };
  for (let i = 0; i < n; i++) {
    const p = rim(i);
    const q = rim((i + 1) % n);
    v.push(0, height, 0, ...q, ...p); // outside
    v.push(0, height * 0.25, 0, ...p, ...q); // underneath
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  return g;
}

function buildBranches(
  b: Builder, p: Pine, tiers: number, points: number, greens: number[], snowCover: number,
): void {
  const trunk = p.height * 0.1;
  b.tube(p.radius * 0.13, p.radius * 0.17, trunk * 2.5, 0, trunk, 0, TIMBER, {}, 7);
  const rise = (p.height - trunk) / (tiers + 0.55);
  for (let i = 0; i < tiers; i++) {
    const r = p.radius * (1 - (i / tiers) * 0.78);
    const y = trunk + i * rise;
    const h = rise * 1.6;
    const turn = i * 0.7;
    b.add(branches(r, h, points), 0, y, 0, greens[i % greens.length]!, { flat: true, ry: turn });
    // Snow lies on the upper part of each skirt, slightly proud of it.
    b.add(branches(r * snowCover, h * snowCover, points), 0, y + h * (1 - snowCover) + 0.06, 0, SNOW, {
      flat: true,
      ry: turn,
      sx: 1.04,
      sz: 1.04,
    });
  }
}

function buildPine(b: Builder, p: Pine, index: number): void {
  b.at(p.x, p.z, index * 1.3);
  b.tube(p.radius * 0.75, p.radius * 1.0, 0.16, 0, 0.05, 0, SNOW, {}, 12);
  buildBranches(b, p, 4, 7, index % 2 ? [0x2f7a56, 0x2a6d4d] : [0x33805f, 0x2b7058], 0.6);
}

function buildTree(b: Builder, tree: Pine): void {
  b.at(tree.x, tree.z);
  b.tube(tree.radius * 0.95, tree.radius * 1.02, 0.35, 0, 0.12, 0, SNOW, {}, 20);
  const tiers = 7;
  buildBranches(b, tree, tiers, 12, [0x1f7a4a, 0x1b6b41], 0.38);

  // A spiral of lights, following the outline of the branches.
  const turns = 6.5;
  const count = 150;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const a = t * turns * TAU;
    const y = 1.25 + t * (tree.height - 2);
    const r = tree.radius * (1 - t * 0.88) * 0.93 + 0.05;
    b.ball(0.085, Math.cos(a) * r, y, Math.sin(a) * r, BULBS[i % BULBS.length]!, { glow: (i % 3) as Glow }, 5);
  }
  // Baubles hanging from the branch tips.
  const colors = [0xd62839, 0xffc93c, 0x3a86ff, 0xf8f9fa, 0x9d4edd];
  for (let i = 0; i < tiers - 1; i++) {
    const rise = (tree.height * 0.9) / (tiers + 0.55);
    const r = tree.radius * (1 - (i / tiers) * 0.78);
    const n = Math.max(4, 12 - i * 2);
    for (let k = 0; k < n; k++) {
      const a = (k / 12) * TAU * (12 / n) - i * 0.7;
      b.ball(0.17, Math.cos(a) * r * 0.95, tree.height * 0.1 + i * rise - 0.02, Math.sin(a) * r * 0.95,
        colors[(k + i) % colors.length]!, {}, 9);
    }
  }
  // Star.
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2;
    const r = i % 2 === 0 ? 0.75 : 0.32;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (const ry of [0, Math.PI / 2]) {
    b.add(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }),
      ry ? -0.06 : 0, tree.height + 0.35, ry ? 0 : -0.06, 0xffd84d, { glow: 'steady', ry });
  }
}

// -- Buildings ---------------------------------------------------------------

function buildHouse(b: Builder, h: House): void {
  b.at(h.x, h.z, h.rot);
  const { width: w, depth: d, wallHeight: wh, roofHeight: rh } = h;
  const hx = w / 2;
  const hz = d / 2;

  // Walls and the triangular gable above them.
  b.box(w, wh, d, 0, wh / 2, 0, h.wall);
  const gable = new THREE.Shape([
    new THREE.Vector2(-hx, 0), new THREE.Vector2(hx, 0), new THREE.Vector2(0, rh),
  ]);
  b.add(new THREE.ExtrudeGeometry(gable, { depth: d, bevelEnabled: false }), 0, wh, -hz, h.wall);

  // Timber framing.
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) b.box(0.22, wh, 0.22, x * hx, wh / 2, z * hz, TIMBER);
  }
  for (const z of [-1, 1]) {
    b.box(w + 0.2, 0.18, 0.14, 0, wh, z * hz, TIMBER);
    b.box(0.14, rh * 0.95, 0.1, 0, wh + rh * 0.47, z * (hz + 0.01), TIMBER);
  }
  // Snow drifted against the foot of the walls.
  b.roundBox(w + 0.5, 0.45, d + 0.5, 0.2, 0, 0.06, 0, SNOW);

  // Roof: a thin wooden layer under a thick quilt of snow.
  const slope = Math.atan2(rh, hx);
  const length = Math.hypot(hx, rh) + 0.6;
  for (const side of [-1, 1]) {
    const along = (dist: number, up: number) => [
      side * (Math.cos(slope) * dist + Math.sin(slope) * up),
      wh + rh - Math.sin(slope) * dist + Math.cos(slope) * up,
    ] as const;
    const [bx, by] = along(length / 2, 0.05);
    b.box(length, 0.12, d + 0.7, bx, by, 0, TIMBER, { rz: -side * slope });
    const [sx, sy] = along(length / 2 - 0.05, 0.25);
    b.roundBox(length + 0.12, 0.38, d + 0.95, 0.18, sx, sy, 0, SNOW, { rz: -side * slope });

    // Fairy lights along the front edge.
    const bulbs = Math.floor(length / 0.42);
    for (let i = 0; i <= bulbs; i++) {
      const [lx, ly] = along(0.15 + i * 0.42, -0.06);
      const color = BULBS[(i + (side > 0 ? 2 : 0)) % BULBS.length]!;
      b.ball(0.085, lx, ly, hz + 0.42, color, { glow: (i % 3) as Glow }, 5);
    }
  }

  // Chimney.
  const cx = hx * 0.5;
  const top = wh + rh + 0.55;
  const bottom = wh + rh * 0.4;
  b.box(0.75, top - bottom, 0.75, cx, (top + bottom) / 2, -hz * 0.35, 0x9c4a3c);
  b.box(0.92, 0.16, 0.92, cx, top, -hz * 0.35, 0x7e3a2f);
  b.roundBox(0.98, 0.24, 0.98, 0.1, cx, top + 0.17, -hz * 0.35, SNOW);

  // Front door with a wreath and a little snowy canopy.
  const front = hz + 0.04;
  b.box(1.25, 2.05, 0.1, 0, 1.03, front, 0xf3e9d8);
  b.box(1, 1.85, 0.14, 0, 0.95, front, h.door);
  b.ball(0.06, 0.36, 0.95, front + 0.1, 0xffd166, {}, 6);
  b.ring(0.24, 0.075, 0, 1.4, front + 0.1, 0x2d6a4f);
  b.ball(0.08, 0, 1.16, front + 0.17, 0xd62839, {}, 6);
  b.roundBox(1.6, 0.2, 0.6, 0.1, 0, 2.18, front + 0.2, SNOW);
  b.roundBox(1.3, 0.14, 0.7, 0.06, 0, 0.08, front + 0.35, SNOW_SHADE);

  const window = (x: number, y: number, z: number, ry: number, size = 0.95) => {
    const out = (dist: number) => [x + Math.sin(ry) * dist, z + Math.cos(ry) * dist] as const;
    const [fx, fz] = out(0.03);
    b.box(size + 0.22, size + 0.22, 0.1, fx, y, fz, 0xf3e9d8, { ry });
    const [px, pz] = out(0.07);
    b.box(size, size, 0.06, px, y, pz, WINDOW, { ry, glow: 'steady' });
    const [mx, mz] = out(0.1);
    b.box(0.07, size, 0.05, mx, y, mz, 0xf3e9d8, { ry });
    b.box(size, 0.07, 0.05, mx, y, mz, 0xf3e9d8, { ry });
    const [sx, sz] = out(0.14);
    b.roundBox(size + 0.34, 0.16, 0.3, 0.07, sx, y - size / 2 - 0.1, sz, SNOW, { ry });
  };
  const wy = wh * 0.56;
  window(-w * 0.32, wy, hz, 0);
  window(w * 0.32, wy, hz, 0);
  window(0, wh + rh * 0.36, hz, 0, 0.7);
  window(-w * 0.24, wy, -hz, Math.PI);
  window(w * 0.24, wy, -hz, Math.PI);
  window(hx, wy, 0, Math.PI / 2);
  window(-hx, wy, 0, -Math.PI / 2);
}

function buildFence(b: Builder, f: Fence): void {
  b.at(f.x, f.z, f.rot);
  const t = FENCE.thickness;
  for (const y of [0.32, 0.68]) b.box(f.length, 0.09, t * 0.5, 0, y, 0, 0x8a5a3b);
  const count = Math.round(f.length / 0.24);
  for (let i = 0; i <= count; i++) {
    const x = -f.length / 2 + (i / count) * f.length;
    const h = FENCE.height * (i % 2 ? 0.86 : 0.94);
    b.box(0.15, h, t * 0.7, x, h / 2, 0, i % 2 ? 0x9c6844 : 0xa87350);
    b.ball(0.1, x, h, 0, SNOW, { sy: 0.6 }, 6);
  }
}

function buildStreetlight(b: Builder, l: Streetlight): void {
  b.at(l.x, l.z);
  const h = STREETLIGHT.height;
  const iron = 0x2b3a4a;
  b.tube(0.24, 0.32, 0.35, 0, 0.17, 0, iron, {}, 8);
  b.tube(0.07, 0.1, h - 0.7, 0, (h - 0.7) / 2, 0, iron, {}, 8);
  b.box(0.42, 0.06, 0.42, 0, h - 0.68, 0, iron);
  b.box(0.32, 0.48, 0.32, 0, h - 0.4, 0, 0xffdf9e, { glow: 'steady' });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.05, 0.5, 0.05, x * 0.17, h - 0.4, z * 0.17, iron);
  b.cone(0.36, 0.26, 0, h - 0.04, 0, iron, { ry: Math.PI / 4 }, 4);
  b.ball(0.24, 0, h + 0.02, 0, SNOW, { sy: 0.55 }, 8);
  // Wreath and bow.
  b.ring(0.22, 0.07, 0, h - 1.25, 0.1, 0x2d6a4f);
  b.ball(0.09, 0, h - 1.46, 0.17, 0xd62839, {}, 6);
}

// -- Snow, presents and snowmen ----------------------------------------------

function buildSnowbank(b: Builder, s: Snowbank): void {
  b.at(s.x, s.z, s.rot);
  const { length: l, height: h, thickness: t } = s;
  // Sunk into the ground so only the top edges look rounded.
  b.roundBox(l, h + 0.5, t, 0.32, 0, h / 2 - 0.25, 0, SNOW);
  b.roundBox(l * 0.55, h * 0.6, t * 1.25, 0.28, -l * 0.16, h * 0.18, 0, SNOW_SHADE);
  b.roundBox(l + 0.3, 0.4, t + 0.35, 0.18, 0, 0.02, 0, SNOW);
}

export function buildPresent(b: Builder, p: Present): void {
  b.at(p.x, p.z, p.rot);
  const { size: s, height: h } = p;
  b.roundBox(s, h, s, 0.05, 0, h / 2, 0, p.paper);
  b.roundBox(s * 1.05, h * 0.2, s * 1.05, 0.04, 0, h * 0.92, 0, p.paper);
  b.box(s * 0.18, h * 1.03, s * 1.07, 0, h / 2, 0, p.ribbon);
  b.box(s * 1.07, h * 1.03, s * 0.18, 0, h / 2, 0, p.ribbon);
  for (const side of [-1, 1]) {
    b.ring(s * 0.15, s * 0.05, side * s * 0.15, h + s * 0.13, 0, p.ribbon, { rz: side * 0.5, sx: 1.2 });
  }
  b.ball(s * 0.08, 0, h + s * 0.08, 0, p.ribbon, {}, 6);
}

export function buildSnowman(b: Builder, s: Snowman): void {
  b.at(s.x, s.z, s.rot);
  const r = SNOWMAN.radius;
  b.ball(r, 0, r * 0.82, 0, SNOW, {}, 16);
  b.ball(r * 0.74, 0, r * 1.95, 0, SNOW, {}, 14);
  b.ball(r * 0.55, 0, r * 2.85, 0, SNOW, {}, 14);
  const face = r * 0.5;
  const y = r * 2.9;
  b.cone(0.07, 0.42, 0, y, face + 0.17, 0xf77f00, { rx: Math.PI / 2 }, 7);
  for (const x of [-1, 1]) b.ball(0.05, x * 0.13, y + 0.12, face * 0.94, 0x22262e, {}, 6);
  for (let i = -2; i <= 2; i++) {
    b.ball(0.032, i * 0.065, y - 0.15 + Math.abs(i) * 0.025, face * 0.95, 0x22262e, {}, 5);
  }
  for (let i = 0; i < 3; i++) b.ball(0.05, 0, r * 1.7 + i * 0.17, r * 0.72, 0x22262e, {}, 6);
  b.ring(r * 0.46, 0.1, 0, r * 2.42, 0, s.scarf, { rx: Math.PI / 2 });
  b.roundBox(0.18, 0.5, 0.08, 0.03, 0.18, r * 2.05, r * 0.68, s.scarf, { rz: 0.15 });
  b.tube(0.42, 0.42, 0.05, 0, r * 3.32, 0, 0x22262e, {}, 14);
  b.tube(0.25, 0.27, 0.38, 0, r * 3.6, 0, 0x22262e, {}, 14);
  b.tube(0.28, 0.28, 0.08, 0, r * 3.42, 0, s.scarf, {}, 14);
  for (const x of [-1, 1]) {
    b.tube(0.025, 0.04, 0.75, x * r * 1.05, r * 2.2, 0, TIMBER, { rz: -x * 1.05 }, 5);
  }
}

// -- Ground and surroundings -------------------------------------------------

/** Side of the square the painted ground texture covers, in metres. */
const GROUND_SPAN = ARENA.size + 14;

/** Height of the land: flat for play, then rolling hills beyond the edge. */
function landHeight(x: number, z: number): number {
  const beyond = Math.max(Math.abs(x), Math.abs(z)) - ARENA.size / 2 - 3;
  if (beyond <= 0) return 0;
  const hills = Math.sin(x * 0.07) * 1.6 + Math.cos(z * 0.09 + 1) * 1.5 + 2.2;
  return Math.min(1, beyond / 22) * hills;
}

/**
 * Paints paths, soft shadows and pools of lamplight into one texture. It costs
 * the same to draw as plain white, yet gives phones the look of real lighting.
 */
function createGround(world: World, colliders: readonly Collider[], quality: Quality): THREE.Mesh {
  const size = quality.groundTexture;
  const scale = size / GROUND_SPAN;
  const px = (v: number) => (v + GROUND_SPAN / 2) * scale;
  const random = seededRandom(12);

  const canvas = drawCanvas(size, size, (ctx) => {
    ctx.fillStyle = css(0xeaf1ff);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 320; i++) {
      const light = random() < 0.5;
      softCircle(ctx, random() * size, random() * size, (1 + random() * 3.5) * scale,
        light ? 0xffffff : 0xc3d3f2, light ? 0.5 : 0.28);
    }

    // Trodden paths from each front door to the square, and around the tree.
    ctx.lineCap = 'round';
    for (const [width, color, alpha] of [[2.6, 0xc9d6ef, 0.5], [1.7, 0xb9c8e6, 0.55]] as const) {
      ctx.strokeStyle = css(color, alpha);
      ctx.lineWidth = width * scale;
      ctx.beginPath();
      ctx.arc(px(0), px(0), 5.2 * scale, 0, TAU);
      for (const h of world.houses) {
        const doorX = h.x + Math.sin(h.rot) * (h.depth / 2 + 0.4);
        const doorZ = h.z + Math.cos(h.rot) * (h.depth / 2 + 0.4);
        const d = Math.hypot(doorX, doorZ);
        ctx.moveTo(px(doorX), px(doorZ));
        ctx.quadraticCurveTo(px(doorX * 0.6 + doorZ * 0.08), px(doorZ * 0.6 - doorX * 0.08),
          px((doorX / d) * 5.2), px((doorZ / d) * 5.2));
      }
      ctx.stroke();
    }
    // Footprints.
    for (let i = 0; i < 900; i++) {
      const a = random() * TAU;
      const r = 4 + random() * 15;
      ctx.fillStyle = css(0x9fb2d8, 0.35);
      ctx.beginPath();
      ctx.ellipse(px(Math.cos(a) * r), px(Math.sin(a) * r), 0.09 * scale, 0.16 * scale, a, 0, TAU);
      ctx.fill();
    }

    // Contact shadows under everything solid. Layered instead of blurred,
    // because Safari's canvas has no blur filter.
    ctx.fillStyle = css(0x4a62a0, 0.13);
    for (let grow = 0.05; grow < 0.7; grow += 0.12) {
      for (const c of colliders) {
        ctx.save();
        ctx.translate(px(c.x + 0.15), px(c.z + 0.2));
        ctx.beginPath();
        if (c.kind === 'block') {
          ctx.rotate(-c.rot);
          const [hx, hz] = [(c.hx + grow) * scale, (c.hz + grow) * scale];
          ctx.roundRect(-hx, -hz, hx * 2, hz * 2, grow * scale);
        } else if (c.y0 === 0) {
          ctx.arc(0, 0, (c.r + grow) * scale, 0, TAU);
        }
        ctx.fill();
        ctx.restore();
      }
    }

    // Lamplight, windows and the tree.
    for (const l of world.streetlights) softCircle(ctx, px(l.x), px(l.z), 4.6 * scale, 0xffb347, 0.6);
    for (const h of world.houses) {
      const d = h.depth / 2 + 1;
      softCircle(ctx, px(h.x + Math.sin(h.rot) * d), px(h.z + Math.cos(h.rot) * d), 3.8 * scale, 0xffb347, 0.55);
    }
    softCircle(ctx, px(world.tree.x), px(world.tree.z), 7 * scale, 0xffc76b, 0.5);
  });
  const map = colorTexture(canvas);
  map.anisotropy = 4;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(GROUND_SPAN, GROUND_SPAN).rotateX(-Math.PI / 2),
    quality.shadowMapSize > 0
      ? new THREE.MeshStandardMaterial({ map, roughness: 1 })
      : new THREE.MeshLambertMaterial({ map }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** The snow wall around the arena, and the hills and forest past it. */
export function createOutskirts(quality: Quality): THREE.Group {
  const group = new THREE.Group();
  const random = seededRandom(77);
  const b = new Builder(quality.detail);
  const half = ARENA.size / 2;

  const lumps = Math.round(ARENA.size / 2.2);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    for (let i = 0; i <= lumps; i++) {
      const along = -half - 0.6 + (i / lumps) * (ARENA.size + 1.2);
      const out = half + 0.75;
      b.at(Math.cos(a) * out - Math.sin(a) * along, Math.sin(a) * out + Math.cos(a) * along, -a + (random() - 0.5) * 0.3);
      const h = ARENA.wallHeight * (0.92 + random() * 0.3);
      b.roundBox(1.55, h + 0.5, 2.9, 0.42, 0, h / 2 - 0.25, 0, random() < 0.5 ? SNOW : SNOW_SHADE);
    }
  }

  for (let i = 0; i < quality.forestTrees; i++) {
    const a = random() * TAU;
    // Distance from the edge of the square arena, denser near it.
    const reach = half + 4.5 + random() ** 1.6 * 48;
    const stretch = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = Math.cos(a) * reach * stretch;
    const z = Math.sin(a) * reach * stretch;
    const height = 4.5 + random() * 5;
    b.at(x, z, random() * TAU, landHeight(x, z) - 0.2);
    const green = random() < 0.5 ? 0x2c6a55 : 0x27604f;
    buildBranches(b, { x, z, radius: height * 0.29, height }, 3, 6, [green], 0.62);
  }

  // Land beyond the painted ground.
  const land = new THREE.PlaneGeometry(360, 360, 72, 72).rotateX(-Math.PI / 2);
  const position = land.attributes.position!;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, landHeight(x, z) - 0.15);
  }
  land.computeVertexNormals();
  b.at(0, 0).add(land, 0, 0, 0, 0xe6eefe);

  group.add(new THREE.Mesh(b.buildSolid(), new THREE.MeshLambertMaterial({ vertexColors: true })));
  holdStill(group);
  return group;
}
