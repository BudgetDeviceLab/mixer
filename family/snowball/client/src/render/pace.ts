/**
 * Keeps the picture up to date on slow graphics chips.
 *
 * Browsers let frames queue up when the chip can't draw them fast enough, and
 * then everything on screen happened a while ago. So this does two things: it
 * leaves out frames instead of letting them queue, and it makes the picture
 * simpler until the chip keeps up. Now and then it tries a better picture again.
 */
import type { WebGLRenderer } from 'three';

export interface Detail {
  /** Real lights at the streetlights. The most expensive part by far. */
  lamps: boolean;
  /** Share of the full resolution, in each direction. */
  scale: number;
}

/** From the best picture to the fastest. */
export const DETAILS: readonly Detail[] = [
  { lamps: true, scale: 1 },
  { lamps: false, scale: 1 },
  { lamps: false, scale: 0.8 },
  { lamps: false, scale: 0.64 },
  { lamps: false, scale: 0.5 },
  { lamps: false, scale: 0.4 },
];

/** Tells when the graphics chip has finished what it was given. */
export interface Gpu<Mark> {
  /** Marks the end of a frame. Null if that isn't possible. */
  mark(): Mark | null;
  isDone(mark: Mark): boolean;
}

/** More than this many unfinished frames would show as delay. */
const MAX_WAITING = 2;
/** Taking longer than this means fewer than 60 frames per second. */
const SLOW_MS = 14;
/** The latest frames to judge by, and how many of them may be slow. */
const JUDGED = 10;
const SLOW_ALLOWED = 4;
/** Frames not to judge after a change, while the chip prepares for it. */
const SETTLING = 3;
/** When to try a better picture. Doubles each time that turns out badly. */
const PATIENCE_MS = 10_000;
const MAX_PATIENCE_MS = 5 * 60_000;
/** In case a graphics driver never reports back. */
const GIVE_UP_MS = 1000;

export class Pace<Mark> {
  level = 0;
  private readonly gpu: Gpu<Mark>;
  private readonly levels: number;
  private readonly onChange: (level: number) => void;
  private waiting: { mark: Mark; since: number; allowed: number; slow: boolean }[] = [];
  private judged: boolean[] = [];
  private settling = SETTLING;
  private patience = PATIENCE_MS;
  private tryAt = Infinity;
  private hasTried = false;

  constructor(gpu: Gpu<Mark>, levels: number, onChange: (level: number) => void) {
    this.gpu = gpu;
    this.levels = levels;
    this.onChange = onChange;
  }

  /** Call on every screen refresh. False means to leave this frame out. */
  ready(now: number): boolean {
    this.waiting = this.waiting.filter((frame) => {
      const age = now - frame.since;
      const done = this.gpu.isDone(frame.mark) || age > GIVE_UP_MS;
      if (!done && age >= frame.allowed) frame.slow = true;
      if (done) this.judge(frame.slow);
      return !done;
    });
    if (this.judged.filter(Boolean).length > SLOW_ALLOWED) {
      if (this.hasTried) this.patience = Math.min(this.patience * 2, MAX_PATIENCE_MS);
      this.change(Math.min(this.level + 1, this.levels - 1), now);
    } else if (this.level > 0 && now >= this.tryAt) {
      this.hasTried = true;
      this.change(this.level - 1, now);
    }
    return this.waiting.length < MAX_WAITING;
  }

  /** Call after drawing. */
  drawn(now: number): void {
    const mark = this.gpu.mark();
    if (mark === null) return;
    // On fast screens a frame may have to wait for the one before it, which is fine.
    const allowed = SLOW_MS * (this.waiting.length + 1);
    this.waiting.push({ mark, since: now, allowed, slow: false });
  }

  private judge(slow: boolean): void {
    if (this.settling > 0) {
      this.settling--;
      return;
    }
    this.judged.push(slow);
    if (this.judged.length > JUDGED) this.judged.shift();
  }

  private change(level: number, now: number): void {
    this.judged = [];
    this.settling = SETTLING;
    this.tryAt = now + this.patience;
    if (level === this.level) return;
    this.level = level;
    this.onChange(level);
  }
}

export function gpuOf(renderer: WebGLRenderer): Gpu<WebGLSync> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  return {
    mark() {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return sync;
    },
    isDone(sync) {
      // Anything else, such as having lost the graphics, isn't worth waiting for.
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(sync);
      return true;
    },
  };
}
