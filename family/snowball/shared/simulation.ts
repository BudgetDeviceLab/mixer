/**
 * Player movement and snowball flight. Pure functions with no knowledge of
 * networking or rendering, run by the server (authoritatively), by clients
 * (for prediction) and by tests.
 */
import { DT, PLAYER, SNOWBALL } from './config.ts';
import {
  resolveCircle,
  sweepColliders,
  sweepCylinder,
  sweepGround,
  type Collider,
  type SweepHit,
} from './colliders.ts';
import { clamp, wrapAngle, type Vec3 } from './math.ts';

/** One simulation step's worth of player intent. */
export interface PlayerInput {
  /** Increases by one per input so the server can acknowledge it. */
  seq: number;
  /** Strafe, -1 (left) to 1 (right). */
  moveX: number;
  /** -1 (backward) to 1 (forward). */
  moveZ: number;
  yaw: number;
  pitch: number;
  fire: boolean;
  /** Server time the player was looking at, for lag compensation. */
  viewTime: number;
}

/** The part of a player's state that inputs act on. */
export interface PlayerBody {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  /** Seconds until another snowball is ready. */
  cooldown: number;
}

/**
 * Advances a player by one fixed step. Returns true if a snowball was thrown.
 *
 * The cooldown is counted in inputs, not wall-clock time, so client and server
 * always agree about it even when packets arrive in clumps.
 */
export function stepPlayer(
  body: PlayerBody,
  input: PlayerInput,
  colliders: readonly Collider[],
): boolean {
  body.yaw = wrapAngle(input.yaw);
  body.pitch = clamp(input.pitch, -PLAYER.maxPitch, PLAYER.maxPitch);

  // Limit diagonal movement to the same top speed.
  const length = Math.hypot(input.moveX, input.moveZ);
  const scale = PLAYER.maxSpeed / Math.max(1, length);
  const strafe = input.moveX * scale;
  const forward = input.moveZ * scale;
  const sin = Math.sin(body.yaw);
  const cos = Math.cos(body.yaw);
  const targetVx = -sin * forward + cos * strafe;
  const targetVz = -cos * forward - sin * strafe;

  const dvx = targetVx - body.vx;
  const dvz = targetVz - body.vz;
  const change = Math.hypot(dvx, dvz);
  const maxChange = PLAYER.acceleration * DT;
  const k = change > maxChange ? maxChange / change : 1;
  body.vx += dvx * k;
  body.vz += dvz * k;

  const startX = body.x;
  const startZ = body.z;
  body.x += body.vx * DT;
  body.z += body.vz * DT;
  resolveCircle(body, PLAYER.radius, colliders);
  // Whatever an obstacle blocked is lost, so players slide along walls without
  // storing up speed against them.
  body.vx = clamp((body.x - startX) / DT, -PLAYER.maxSpeed, PLAYER.maxSpeed);
  body.vz = clamp((body.z - startZ) / DT, -PLAYER.maxSpeed, PLAYER.maxSpeed);

  body.cooldown = Math.max(0, body.cooldown - DT);
  if (input.fire && body.cooldown < 1e-6) {
    body.cooldown = SNOWBALL.cooldown;
    return true;
  }
  return false;
}

/** Where a snowball starts and how fast it is going. */
export interface Launch {
  origin: Vec3;
  velocity: Vec3;
}

export function launchSnowball(body: Pick<PlayerBody, 'x' | 'z' | 'yaw' | 'pitch'>): Launch {
  const pitch = body.pitch + SNOWBALL.lift;
  const flat = Math.cos(pitch) * SNOWBALL.speed;
  return {
    origin: { x: body.x, y: PLAYER.eyeHeight, z: body.z },
    velocity: {
      x: -Math.sin(body.yaw) * flat,
      y: Math.sin(pitch) * SNOWBALL.speed,
      z: -Math.cos(body.yaw) * flat,
    },
  };
}

/** Position `t` seconds after launch. Writes to `out` to avoid garbage. */
export function snowballAt(launch: Launch, t: number, out: Vec3): Vec3 {
  out.x = launch.origin.x + launch.velocity.x * t;
  out.y = launch.origin.y + launch.velocity.y * t - 0.5 * SNOWBALL.gravity * t * t;
  out.z = launch.origin.z + launch.velocity.z * t;
  return out;
}

/** What a snowball runs into between two points: scenery or ground. */
export function sweepWorld(a: Vec3, b: Vec3, colliders: readonly Collider[]): SweepHit | null {
  const solid = sweepColliders(a, b, SNOWBALL.radius, colliders);
  const ground = sweepGround(a, b, SNOWBALL.radius);
  if (!solid) return ground;
  if (!ground) return solid;
  return solid.t <= ground.t ? solid : ground;
}

/** Contact fraction for a snowball against a player standing at (x, z). */
export function sweepPlayer(a: Vec3, b: Vec3, x: number, z: number): number | null {
  return sweepCylinder(a, b, SNOWBALL.radius + SNOWBALL.hitForgiveness, {
    kind: 'cylinder',
    x,
    z,
    r: PLAYER.radius,
    y0: 0,
    y1: PLAYER.height,
  });
}

/**
 * Pitch that lands a snowball at `height` after travelling `distance`, or null
 * if it is out of range. Used by bots.
 */
export function pitchToHit(distance: number, height: number): number | null {
  const v2 = SNOWBALL.speed * SNOWBALL.speed;
  const g = SNOWBALL.gravity;
  const dy = height - PLAYER.eyeHeight;
  const disc = v2 * v2 - g * (g * distance * distance + 2 * dy * v2);
  if (disc < 0 || distance < 1e-3) return null;
  return Math.atan((v2 - Math.sqrt(disc)) / (g * distance)) - SNOWBALL.lift;
}
