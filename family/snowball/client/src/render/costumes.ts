/**
 * The six costumes, as shapes for the body, head and limbs. Every one leaves the
 * same oval opening for the face and uses the player's colour somewhere.
 *
 * Characters face -Z. Limbs hang from their joint at the origin.
 */
import * as THREE from 'three';
import { TAU } from '../../../shared/math.ts';
import type { Costume, Look } from '../../../shared/look.ts';
import { Builder } from './builder.ts';

export const HEAD_RADIUS = 0.5;

export interface Parts {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  leg: THREE.BufferGeometry;
}

const FUR = 0xfdfdff;
const BOOT = 0x4a3328;
const COAL = 0x22262e;
const GOLD = 0xffd166;
const FLAT = { rx: Math.PI / 2 };

const darker = (color: number, by = 0.6) => new THREE.Color(color).multiplyScalar(by).getHex();

type Design = Record<keyof Parts, (b: Builder, color: number) => void>;

/** The trim around the face, which hides the edge of the photo. */
function rim(b: Builder, color: number, thickness = 0.075): void {
  b.add(new THREE.TorusGeometry(0.4, thickness, 8, b.segments(22)), 0, 0, -0.3, color, { sx: 0.93, sy: 1.1 });
}

function scarf(b: Builder, color: number): void {
  b.ring(0.25, 0.09, 0, 0.93, 0, color, FLAT);
  b.roundBox(0.17, 0.42, 0.07, 0.03, 0.15, 0.78, 0.3, color, { rx: -0.35, rz: 0.2 });
}

function mittenArm(b: Builder, sleeve: number, cuff: number, mitten: number): void {
  b.tube(0.1, 0.12, 0.36, 0, -0.16, 0, sleeve, {}, 9);
  b.ring(0.12, 0.05, 0, -0.33, 0, cuff, FLAT);
  b.ball(0.18, 0, -0.47, 0, mitten);
  b.ball(0.075, 0, -0.42, -0.16, mitten, {}, 7);
}

function bootLeg(b: Builder, trouser: number, cuff: number, boot: number): void {
  b.tube(0.13, 0.13, 0.26, 0, -0.12, 0, trouser, {}, 9);
  b.roundBox(0.27, 0.2, 0.42, 0.09, 0, -0.32, -0.06, boot);
  b.ring(0.13, 0.05, 0, -0.2, 0, cuff, FLAT);
}

const DESIGNS: Record<Costume, Design> = {
  santa: {
    body(b, color) {
      b.tube(0.25, 0.43, 0.54, 0, 0.62, 0, color, {}, 14);
      b.ball(0.25, 0, 0.87, 0, color, { sy: 0.6 });
      b.ring(0.41, 0.08, 0, 0.37, 0, FUR, FLAT);
      b.box(0.11, 0.5, 0.04, 0, 0.63, -0.355, FUR, { rx: -0.32 });
      b.tube(0.375, 0.395, 0.1, 0, 0.54, 0, 0x2b2b33, {}, 14);
      b.box(0.18, 0.14, 0.06, 0, 0.54, -0.39, GOLD);
      b.ring(0.24, 0.09, 0, 0.92, 0, FUR, FLAT);
    },
    head(b, color) {
      b.ball(HEAD_RADIUS, 0, 0, 0, color, {}, 18);
      rim(b, FUR);
      // A beard that hangs below the face, never over it.
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.27;
        b.ball(0.12, Math.sin(a) * 0.4, -Math.cos(a) * 0.49, -0.3, FUR, {}, 8);
        if (i % 2 === 0) b.ball(0.12, Math.sin(a) * 0.27, -Math.cos(a) * 0.6, -0.3, FUR, {}, 8);
      }
      b.ring(0.36, 0.105, 0, 0.39, 0.05, FUR, { rx: Math.PI / 2 - 0.12 });
      b.cone(0.36, 0.5, 0, 0.62, 0.08, color, { rx: 0.18 }, 14);
      b.cone(0.17, 0.4, 0.1, 0.82, 0.22, color, { rx: 0.9, rz: -0.6 });
      b.ball(0.12, 0.23, 0.88, 0.37, FUR, {}, 9);
    },
    arm: (b, color) => mittenArm(b, color, FUR, 0x2b2b33),
    leg: (b, color) => bootLeg(b, color, FUR, 0x2b2b33),
  },

  elf: {
    body(b, color) {
      const trim = 0xfff1c9;
      b.tube(0.22, 0.37, 0.5, 0, 0.62, 0, color, {}, 14);
      b.ball(0.23, 0, 0.86, 0, color, { sy: 0.6 });
      b.tube(0.325, 0.34, 0.08, 0, 0.56, 0, BOOT, {}, 14);
      b.box(0.14, 0.12, 0.05, 0, 0.56, -0.34, GOLD);
      // Pointed collar and hem.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const [x, z] = [Math.sin(a), Math.cos(a)];
        b.cone(0.12, 0.26, x * 0.27, 0.8, z * 0.27, trim, { rx: Math.PI, ry: a, sz: 0.5 }, 5);
        b.cone(0.13, 0.22, x * 0.34, 0.31, z * 0.34, color, { rx: Math.PI, ry: a, sz: 0.5 }, 5);
      }
      b.ring(0.23, 0.06, 0, 0.92, 0, trim, FLAT);
    },
    head(b, color) {
      b.ball(HEAD_RADIUS, 0, 0, 0, color, {}, 18);
      rim(b, 0xfff1c9);
      for (const side of [-1, 1]) {
        b.cone(0.15, 0.5, side * 0.62, 0.1, -0.04, 0xf0b78f, { rz: side * -1.15, sz: 0.45 }, 8);
      }
      b.ring(0.34, 0.08, 0, 0.4, 0.04, 0xfff1c9, FLAT);
      b.cone(0.35, 0.62, 0, 0.7, 0.04, color, { rx: 0.1 }, 12);
      b.cone(0.15, 0.36, 0, 1.0, 0.16, color, { rx: 0.9 }, 9);
      b.ball(0.085, 0, 1.08, 0.32, GOLD, {}, 9);
    },
    arm: (b, color) => mittenArm(b, color, 0xfff1c9, darker(color)),
    leg(b, color) {
      for (let i = 0; i < 4; i++) {
        b.tube(0.115, 0.115, 0.07, 0, -0.03 - i * 0.07, 0, i % 2 ? 0xd62839 : FUR, {}, 9);
      }
      b.roundBox(0.24, 0.16, 0.4, 0.08, 0, -0.34, -0.05, darker(color));
      // Curly toe with a bell.
      b.ball(0.09, 0, -0.29, -0.27, darker(color), {}, 7);
      b.ball(0.055, 0, -0.18, -0.31, GOLD, {}, 7);
    },
  },

  snowman: {
    body(b, color) {
      b.ball(0.42, 0, 0.55, 0, FUR, { sy: 0.88 }, 16);
      b.ball(0.29, 0, 0.84, 0, FUR, {}, 14);
      for (const [y, z] of [[0.42, 0.4], [0.56, 0.42], [0.7, 0.37]] as const) b.ball(0.045, 0, y, -z, COAL, {}, 7);
      scarf(b, color);
      b.roundBox(0.17, 0.36, 0.07, 0.03, -0.13, 0.78, -0.34, color, { rx: 0.2, rz: 0.12 });
    },
    head(b, color) {
      b.ball(HEAD_RADIUS, 0, 0, 0, 0xf1f6ff, {}, 18);
      rim(b, 0xcfe0fb, 0.06);
      b.tube(0.5, 0.5, 0.06, 0, 0.42, 0.02, COAL, {}, 18);
      b.tube(0.33, 0.31, 0.46, 0, 0.66, 0.02, COAL, {}, 16);
      b.tube(0.325, 0.325, 0.11, 0, 0.5, 0.02, color, {}, 16);
      // Holly on the band.
      b.ball(0.05, 0.05, 0.52, -0.33, 0xd62839, {}, 6);
      b.ball(0.05, -0.03, 0.5, -0.33, 0xd62839, {}, 6);
      b.ball(0.08, 0.15, 0.51, -0.29, 0x2d8a5f, { sy: 0.5 }, 6);
    },
    arm: (b, color) => mittenArm(b, FUR, 0xcfe0fb, color),
    leg: (b) => bootLeg(b, FUR, 0xcfe0fb, COAL),
  },

  reindeer: {
    body(b, color) {
      const coat = 0x9c6b43;
      b.tube(0.23, 0.36, 0.52, 0, 0.62, 0, coat, {}, 14);
      b.ball(0.24, 0, 0.87, 0, coat, { sy: 0.6 });
      b.ball(0.25, 0, 0.6, -0.16, 0xe8cfa8, { sy: 1.05, sz: 0.85 });
      b.ball(0.11, 0, 0.5, 0.36, FUR, {}, 8);
      scarf(b, color);
      b.ball(0.085, 0, 0.84, -0.3, GOLD, {}, 9);
    },
    head(b, color) {
      const coat = 0x9c6b43;
      const antler = 0x6b4a2f;
      b.ball(HEAD_RADIUS, 0, 0, 0, coat, {}, 18);
      rim(b, 0xe8cfa8);
      for (const s of [-1, 1]) {
        b.ball(0.15, s * 0.52, 0.22, 0.02, coat, { sx: 1.5, sy: 0.75, sz: 0.5, rz: s * 0.35 }, 9);
        b.tube(0.035, 0.055, 0.52, s * 0.3, 0.68, 0.04, antler, { rz: s * -0.35 }, 7);
        b.tube(0.028, 0.04, 0.34, s * 0.46, 0.78, 0.04, antler, { rz: s * -1.05 }, 7);
        b.tube(0.028, 0.035, 0.26, s * 0.29, 0.92, 0.04, antler, { rz: s * 0.4 }, 7);
      }
      b.ring(0.33, 0.06, 0, 0.41, 0.03, color, FLAT);
      // Rudolph's nose, small enough not to hide the person behind it.
      b.ball(0.058, 0, -0.045, -0.55, 0xff2d3d, {}, 10);
    },
    arm: (b) => mittenArm(b, 0x9c6b43, 0xe8cfa8, 0x4f3625),
    leg: (b) => bootLeg(b, 0x9c6b43, 0xe8cfa8, 0x4f3625),
  },

  gingerbread: {
    body(b, color) {
      const biscuit = 0xb9743c;
      b.roundBox(0.7, 0.62, 0.42, 0.2, 0, 0.62, 0, biscuit);
      b.ball(0.23, 0, 0.88, 0, biscuit, { sy: 0.6 });
      for (const y of [0.45, 0.6, 0.75]) b.ball(0.06, 0, y, -0.21, color, { sy: 0.85 }, 8);
      for (const s of [-1, 1]) {
        b.cone(0.12, 0.2, s * 0.11, 0.9, -0.27, color, { rz: s * 1.57 }, 8);
        for (let i = 0; i < 5; i++) b.ball(0.035, s * (0.27 + (i % 2) * 0.045), 0.42 + i * 0.085, -0.2, FUR, {}, 6);
      }
      b.ball(0.06, 0, 0.9, -0.29, color, {}, 7);
    },
    head(b, color) {
      const biscuit = 0xb9743c;
      b.ball(HEAD_RADIUS, 0, 0, 0, biscuit, {}, 18);
      rim(b, biscuit, 0.06);
      // Piped icing around the face, and a swirl with a gumdrop on top.
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU;
        b.ball(0.055, Math.cos(a) * 0.375, Math.sin(a) * 0.445, -0.355, FUR, {}, 6);
      }
      b.ring(0.27, 0.075, 0, 0.44, 0, FUR, FLAT);
      b.ring(0.17, 0.07, 0, 0.54, 0, FUR, FLAT);
      b.ball(0.15, 0, 0.62, 0, color, { sy: 1.1 }, 10);
    },
    arm: (b) => mittenArm(b, 0xb9743c, FUR, 0xb9743c),
    leg(b) {
      b.tube(0.14, 0.17, 0.36, 0, -0.17, 0, 0xb9743c, {}, 10);
      b.ball(0.19, 0, -0.33, -0.04, 0xb9743c, { sy: 0.6, sz: 1.2 }, 10);
      b.ring(0.155, 0.035, 0, -0.18, 0, FUR, FLAT);
    },
  },

  pajamas: {
    body(b, color) {
      for (let i = 0; i < 6; i++) {
        const r = 0.37 - i * 0.022;
        b.tube(r - 0.02, r, 0.095, 0, 0.4 + i * 0.09, 0, i % 2 ? FUR : color, {}, 14);
      }
      b.ball(0.24, 0, 0.88, 0, color, { sy: 0.55 });
      for (const y of [0.5, 0.65, 0.8]) b.ball(0.035, 0, y, -0.36 + (y - 0.5) * 0.26, GOLD, {}, 6);
      b.ring(0.21, 0.07, 0, 0.93, 0, FUR, FLAT);
    },
    head(b, color) {
      b.ball(HEAD_RADIUS, 0, 0, 0, color, {}, 18);
      rim(b, FUR);
      b.ring(0.36, 0.09, 0, 0.38, 0.04, FUR, { rx: Math.PI / 2 - 0.1 });
      // A long striped nightcap flopping over to one side.
      const bend = [[0, 0.5, 0.33], [0.05, 0.64, 0.28], [0.15, 0.76, 0.235], [0.29, 0.83, 0.19], [0.43, 0.8, 0.15], [0.54, 0.7, 0.115]] as const;
      bend.forEach(([x, y, r], i) => {
        b.tube(r * 0.86, r, 0.17, x, y, 0.06, i % 2 ? FUR : color, { rz: -i * 0.42 }, 12);
      });
      b.ball(0.12, 0.6, 0.56, 0.06, FUR, {}, 9);
    },
    arm(b, color) {
      for (let i = 0; i < 4; i++) b.tube(0.1, 0.11, 0.09, 0, -0.03 - i * 0.085, 0, i % 2 ? FUR : color, {}, 9);
      b.ball(0.18, 0, -0.47, 0, darker(color));
      b.ball(0.075, 0, -0.42, -0.16, darker(color), {}, 7);
      b.ring(0.11, 0.045, 0, -0.34, 0, FUR, FLAT);
    },
    leg(b, color) {
      for (let i = 0; i < 3; i++) b.tube(0.13, 0.13, 0.09, 0, -0.04 - i * 0.085, 0, i % 2 ? FUR : color, {}, 9);
      // Bunny slippers.
      b.ball(0.19, 0, -0.32, -0.09, 0xffc9dc, { sy: 0.62, sz: 1.35 }, 11);
      for (const s of [-1, 1]) {
        b.ball(0.06, s * 0.07, -0.18, -0.02, 0xffc9dc, { sy: 1.9, sz: 0.6 }, 7);
        b.ball(0.02, s * 0.06, -0.27, -0.3, COAL, {}, 5);
      }
    },
  },
};

/** Shapes are shared between everyone wearing the same costume and colour. */
const cache = new Map<string, Parts>();

export function costumeParts({ costume, color }: Look, detail: number): Parts {
  const key = `${costume} ${color} ${detail}`;
  let parts = cache.get(key);
  if (!parts) {
    const make = (part: keyof Parts) => {
      const b = new Builder(detail);
      DESIGNS[costume][part](b, color);
      return b.buildSolid();
    };
    parts = { body: make('body'), head: make('head'), arm: make('arm'), leg: make('leg') };
    cache.set(key, parts);
  }
  return parts;
}

/** Colours for the wearer's own mittens in first person. */
export function mittenColors({ costume, color }: Look): { sleeve: number; cuff: number; mitten: number } {
  switch (costume) {
    case 'santa': return { sleeve: color, cuff: FUR, mitten: 0x3a3a45 };
    case 'elf': return { sleeve: color, cuff: 0xfff1c9, mitten: darker(color) };
    case 'snowman': return { sleeve: FUR, cuff: 0xcfe0fb, mitten: color };
    case 'reindeer': return { sleeve: 0x9c6b43, cuff: 0xe8cfa8, mitten: 0x5d4230 };
    case 'gingerbread': return { sleeve: 0xb9743c, cuff: FUR, mitten: 0xb9743c };
    case 'pajamas': return { sleeve: color, cuff: FUR, mitten: darker(color) };
  }
}
