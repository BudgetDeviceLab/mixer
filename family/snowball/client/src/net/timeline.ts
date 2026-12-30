/** Turns the 20-per-second snapshots into smooth motion. */
import { Timeline as Shared } from '@codemixer/networking/client/timeline';
import { NET } from '../../../shared/config.ts';
import { lerp, lerpAngle } from '../../../shared/math.ts';
import type { PlayerId, PlayerState, Snapshot } from '../../../shared/protocol.ts';

export interface Pose {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  isProtected: boolean;
}

/** Further than anyone can run between snapshots, so it must be a respawn. */
const TELEPORT_DISTANCE = 3;

export class Timeline extends Shared<Snapshot> {
  constructor() {
    super(NET.interpolationDelayMs);
  }

  /** Where a player should be drawn, or null if they aren't in the snapshot. */
  pose(id: PlayerId, renderTime: number, out: Pose): Pose | null {
    const after = this.firstAfter(renderTime);
    const older = this.snapshots[after - 1];
    const newer = this.snapshots[after];
    const a = older && find(older, id);
    const b = newer && find(newer, id);

    if (a && b) {
      const moved = Math.hypot(b[1] - a[1], b[2] - a[2]);
      if (moved > TELEPORT_DISTANCE) return fill(out, b, 0);
      const f = (renderTime - older.t) / (newer.t - older.t);
      out.x = lerp(a[1], b[1], f);
      out.z = lerp(a[2], b[2], f);
      out.vx = lerp(a[3], b[3], f);
      out.vz = lerp(a[4], b[4], f);
      out.yaw = lerpAngle(a[5], b[5], f);
      out.pitch = lerp(a[6], b[6], f);
      out.isProtected = b[8] === 1;
      return out;
    }
    if (b) return fill(out, b, 0);
    // Snapshots are late: carry on in the same direction for a moment.
    if (a && !newer) return fill(out, a, Math.min(renderTime - older.t, NET.maxExtrapolationMs) / 1000);
    return null;
  }
}

const find = (s: Snapshot, id: PlayerId) => s.players.find((p) => p[0] === id);

function fill(out: Pose, p: PlayerState, ahead: number): Pose {
  out.x = p[1] + p[3] * ahead;
  out.z = p[2] + p[4] * ahead;
  out.vx = p[3];
  out.vz = p[4];
  out.yaw = p[5];
  out.pitch = p[6];
  out.isProtected = p[8] === 1;
  return out;
}
