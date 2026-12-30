/** Grid pathfinding so bots walk around houses instead of into them. */
import { ARENA, PLAYER } from '../../shared/config.ts';
import { isFree, type Collider } from '../../shared/colliders.ts';

export interface Point {
  x: number;
  z: number;
}

const CELL = 1;
/** Keep a little more than a body's width from walls. */
const CLEARANCE = PLAYER.radius + 0.1;

export class NavGrid {
  readonly size = Math.floor(ARENA.size / CELL);
  /** 1 where a player can stand. */
  readonly open: Uint8Array;
  private readonly colliders: readonly Collider[];

  constructor(colliders: readonly Collider[]) {
    this.colliders = colliders;
    this.open = new Uint8Array(this.size * this.size);
    for (let i = 0; i < this.open.length; i++) {
      const p = this.centre(i);
      this.open[i] = isFree(p.x, p.z, CLEARANCE, colliders) ? 1 : 0;
    }
  }

  centre(index: number): Point {
    const half = ARENA.size / 2;
    return {
      x: ((index % this.size) + 0.5) * CELL - half,
      z: (Math.floor(index / this.size) + 0.5) * CELL - half,
    };
  }

  randomOpenPoint(random: () => number): Point {
    for (;;) {
      const i = Math.floor(random() * this.open.length);
      if (this.open[i]) return this.centre(i);
    }
  }

  /** Every open cell that can be walked to from `start`. */
  reachableFrom(start: number): Set<number> {
    const seen = new Set([start]);
    const queue = [start];
    for (const cell of queue) {
      for (const [next] of this.neighbours(cell)) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen;
  }

  /** Shortest route as a list of points ending at `to`, or [] if there is none. */
  path(from: Point, to: Point): Point[] {
    const start = this.nearestOpen(from);
    const goal = this.nearestOpen(to);
    if (start < 0 || goal < 0) return [];

    // A* with a plain array as the queue is plenty for a 50 x 50 grid.
    const cost = new Map([[start, 0]]);
    const previous = new Map<number, number>();
    const frontier = [start];
    const target = this.centre(goal);
    const estimate = (i: number) => {
      const c = this.centre(i);
      return cost.get(i)! + Math.hypot(c.x - target.x, c.z - target.z);
    };
    while (frontier.length > 0) {
      let bestAt = 0;
      for (let i = 1; i < frontier.length; i++) {
        if (estimate(frontier[i]!) < estimate(frontier[bestAt]!)) bestAt = i;
      }
      const current = frontier.splice(bestAt, 1)[0]!;
      if (current === goal) break;
      for (const [next, step] of this.neighbours(current)) {
        const total = cost.get(current)! + step;
        if (total < (cost.get(next) ?? Infinity)) {
          if (!cost.has(next)) frontier.push(next);
          cost.set(next, total);
          previous.set(next, current);
        }
      }
    }
    if (!cost.has(goal)) return [];

    const cells = [goal];
    while (cells[0] !== start) cells.unshift(previous.get(cells[0]!)!);
    return this.straighten(from, cells.map((c) => this.centre(c)));
  }

  /** Drops intermediate points that can be skipped by walking directly. */
  private straighten(from: Point, points: Point[]): Point[] {
    const result: Point[] = [];
    let at = from;
    let i = 0;
    while (i < points.length) {
      let furthest = i;
      for (let j = points.length - 1; j > i; j--) {
        if (this.canWalkStraight(at, points[j]!)) {
          furthest = j;
          break;
        }
      }
      at = points[furthest]!;
      result.push(at);
      i = furthest + 1;
    }
    return result;
  }

  canWalkStraight(a: Point, b: Point): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (!isFree(x, z, PLAYER.radius, this.colliders)) return false;
    }
    return true;
  }

  private nearestOpen(p: Point): number {
    const half = ARENA.size / 2;
    const cx = Math.floor((p.x + half) / CELL);
    const cz = Math.floor((p.z + half) / CELL);
    let best = -1;
    let bestDistance = Infinity;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const i = this.index(cx + dx, cz + dz);
        if (i < 0 || !this.open[i]) continue;
        const c = this.centre(i);
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      }
    }
    return best;
  }

  private index(cx: number, cz: number): number {
    if (cx < 0 || cz < 0 || cx >= this.size || cz >= this.size) return -1;
    return cz * this.size + cx;
  }

  private *neighbours(cell: number): Generator<[cell: number, cost: number]> {
    const cx = cell % this.size;
    const cz = Math.floor(cell / this.size);
    const isOpen = (x: number, z: number) => {
      const i = this.index(x, z);
      return i >= 0 && this.open[i] === 1;
    };
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx === 0 && dz === 0) || !isOpen(cx + dx, cz + dz)) continue;
        // No squeezing diagonally past a corner.
        if (dx !== 0 && dz !== 0 && (!isOpen(cx + dx, cz) || !isOpen(cx, cz + dz))) continue;
        yield [this.index(cx + dx, cz + dz), dx !== 0 && dz !== 0 ? Math.SQRT2 : 1];
      }
    }
  }
}
