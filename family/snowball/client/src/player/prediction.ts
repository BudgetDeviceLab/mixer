/**
 * Moves the local player immediately instead of waiting for the server, then
 * corrects quietly if the server disagrees.
 */
import type { Collider } from '../../../shared/colliders.ts';
import type { PlayerState } from '../../../shared/protocol.ts';
import { stepPlayer, type PlayerBody, type PlayerInput } from '../../../shared/simulation.ts';

/** Differences smaller than this are just rounding in the network messages. */
const TOLERANCE = 0.01;
/** Beyond this, hiding a correction would look worse than jumping. */
const SNAP_DISTANCE = 2.5;

interface Step {
  input: PlayerInput;
  /** State straight after this input was applied. */
  x: number;
  z: number;
  cooldown: number;
}

export class Prediction {
  readonly body: PlayerBody;
  private readonly colliders: readonly Collider[];
  private previous: { x: number; z: number };
  private unacknowledged: Step[] = [];
  /** Visual offset left over from the last correction. Fades to nothing. */
  private error = { x: 0, z: 0 };

  constructor(spawn: { x: number; z: number; yaw: number }, colliders: readonly Collider[]) {
    this.body = { ...spawn, vx: 0, vz: 0, pitch: 0, cooldown: 0 };
    this.previous = { x: spawn.x, z: spawn.z };
    this.colliders = colliders;
  }

  /** Applies one input. Returns true if it threw a snowball. */
  apply(input: PlayerInput): boolean {
    this.previous.x = this.body.x;
    this.previous.z = this.body.z;
    const threw = stepPlayer(this.body, input, this.colliders);
    this.unacknowledged.push(this.record(input));
    // A few seconds is far more than any delay worth recovering from.
    if (this.unacknowledged.length > 150) this.unacknowledged.shift();
    return threw;
  }

  /** Stands still with a snowball ready, as the server does after a win. */
  rest(): void {
    this.body.vx = this.body.vz = this.body.cooldown = 0;
  }

  /** Compares the server's view of this player with what was predicted. */
  reconcile(state: PlayerState): void {
    const [, x, z, vx, vz, , , lastSeq] = state;
    const index = this.unacknowledged.findIndex((s) => s.input.seq === lastSeq);
    if (index < 0) return;
    const step = this.unacknowledged[index]!;
    this.unacknowledged.splice(0, index + 1);
    if (Math.hypot(step.x - x, step.z - z) < TOLERANCE) return;

    // Start from the server's answer and replay everything it hasn't seen yet.
    const { body } = this;
    const beforeX = body.x;
    const beforeZ = body.z;
    const { yaw, pitch } = body;
    Object.assign(body, { x, z, vx, vz, cooldown: step.cooldown });
    for (let i = 0; i < this.unacknowledged.length; i++) {
      const { input } = this.unacknowledged[i]!;
      stepPlayer(body, input, this.colliders);
      this.unacknowledged[i] = this.record(input);
    }
    body.yaw = yaw;
    body.pitch = pitch;

    const dx = beforeX - body.x;
    const dz = beforeZ - body.z;
    this.previous.x -= dx;
    this.previous.z -= dz;
    if (Math.hypot(dx, dz) > SNAP_DISTANCE) {
      this.error.x = this.error.z = 0;
    } else {
      this.error.x += dx;
      this.error.z += dz;
    }
  }

  /**
   * Smooth position for drawing. `alpha` is how far we are between the last
   * step and the next one, from 0 to 1.
   */
  position(alpha: number, dt: number, out: { x: number; z: number }): void {
    const fade = Math.exp(-dt * 10);
    this.error.x *= fade;
    this.error.z *= fade;
    out.x = this.previous.x + (this.body.x - this.previous.x) * alpha + this.error.x;
    out.z = this.previous.z + (this.body.z - this.previous.z) * alpha + this.error.z;
  }

  private record(input: PlayerInput): Step {
    return { input, x: this.body.x, z: this.body.z, cooldown: this.body.cooldown };
  }
}
