/** Decides where the television camera should be. */
import * as THREE from 'three';
import { ARENA, PLAYER } from '../../../shared/config.ts';
import { sweepColliders } from '../../../shared/colliders.ts';
import { clamp, TAU } from '../../../shared/math.ts';
import type { PlayerId } from '../../../shared/protocol.ts';
import { COLLIDERS } from '../../../shared/world.ts';
import type { GameView, Resident } from '../game/view.ts';

export type CameraMode = 'auto' | 'overview' | 'follow';
export const CAMERA_MODES: Record<CameraMode, string> = {
  auto: 'Automatic camera',
  overview: 'Whole village',
  follow: 'Follow the action',
};

const DIRECTOR = {
  orbitSecondsPerLap: 110,
  orbitRadius: ARENA.size * 0.6,
  orbitHeight: ARENA.size * 0.42,
  followDistance: 10,
  followHeight: 7.6,
  /** How much to rise when travelling, to pass over the rooftops. */
  travelLift: 0.45,
  /** In automatic mode, how long to stay on each kind of shot. */
  overviewSeconds: 13,
  followSeconds: 15,
  /** Share of the width to shift the picture left, clear of the leaderboard. */
  leaderboardShift: 0.09,
  /** Stay with someone at least this long, so the picture isn't restless. */
  minSubjectSeconds: 6,
};

export class Director {
  mode: CameraMode = 'auto';
  private readonly view: GameView;
  /** How much each player has been up to lately. */
  private readonly excitement = new Map<PlayerId, number>();
  private time = 0;
  private shotTime = 0;
  private shot: 'overview' | 'follow' = 'overview';
  private subject: PlayerId | null = null;
  private subjectTime = 0;
  private side = 0.6;
  private untilSightCheck = 0;
  private shift = 0;

  private readonly position = new THREE.Vector3(0, 40, 60);
  private readonly target = new THREE.Vector3();
  private readonly wantPosition = new THREE.Vector3();
  private readonly wantTarget = new THREE.Vector3();

  constructor(view: GameView) {
    this.view = view;
  }

  nextMode(): CameraMode {
    const modes = Object.keys(CAMERA_MODES) as CameraMode[];
    this.mode = modes[(modes.indexOf(this.mode) + 1) % modes.length]!;
    this.shotTime = 0;
    return this.mode;
  }

  excite(id: PlayerId, amount: number): void {
    this.excitement.set(id, (this.excitement.get(id) ?? 0) + amount);
  }

  update(dt: number): void {
    this.time += dt;
    this.shotTime += dt;
    this.subjectTime += dt;
    for (const [id, value] of this.excitement) {
      const left = value * Math.exp(-dt * 0.22);
      if (left < 0.05) this.excitement.delete(id);
      else this.excitement.set(id, left);
    }

    this.chooseShot();
    const subject = this.shot === 'follow' ? this.chooseSubject() : undefined;
    if (subject) this.frameFollow(subject, dt);
    else this.frameOverview();

    // Ease toward the wanted framing. Position lags a little behind the target,
    // like a camera operator turning before walking.
    const travel = Math.hypot(this.wantPosition.x - this.position.x, this.wantPosition.z - this.position.z);
    this.wantPosition.y += Math.min(9, Math.max(0, travel - 4) * DIRECTOR.travelLift);
    this.position.lerp(this.wantPosition, 1 - Math.exp(-dt * 1.1));
    this.target.lerp(this.wantTarget, 1 - Math.exp(-dt * 1.7));
    const { camera } = this.view;
    camera.position.copy(this.position);
    camera.lookAt(this.target);

    const wantShift = this.view.roster.size > 0 ? DIRECTOR.leaderboardShift : 0;
    this.shift += (wantShift - this.shift) * (1 - Math.exp(-dt * 1.5));
    // Only the aspect ratio matters here, so any height will do.
    const width = camera.aspect * 1000;
    camera.setViewOffset(width, 1000, width * this.shift, 0, width, 1000);
  }

  private chooseShot(): void {
    if (this.mode !== 'auto') {
      this.shot = this.mode;
      return;
    }
    const limit = this.shot === 'overview' ? DIRECTOR.overviewSeconds : DIRECTOR.followSeconds;
    if (this.shotTime < limit) return;
    this.shotTime = 0;
    this.shot = this.shot === 'overview' && this.view.residents.size > 0 ? 'follow' : 'overview';
    this.subject = null;
  }

  private chooseSubject(): Resident | undefined {
    const current = this.subject === null ? undefined : this.view.residents.get(this.subject);
    if (current?.visible && this.subjectTime < DIRECTOR.minSubjectSeconds) return current;

    let best = current?.visible ? current : undefined;
    // Someone else has to be clearly more interesting to steal the shot.
    let bestScore = best ? (this.excitement.get(best.id) ?? 0) * 1.5 + 0.5 : -1;
    for (const r of this.view.visibleResidents()) {
      const human = this.view.roster.get(r.id)?.isBot ? 0 : 1.5;
      const score = (this.excitement.get(r.id) ?? 0) + human;
      if (score > bestScore) {
        best = r;
        bestScore = score;
      }
    }
    if (best && best.id !== this.subject) {
      this.subject = best.id;
      this.subjectTime = 0;
      this.untilSightCheck = 0;
    }
    return best;
  }

  private frameOverview(): void {
    const angle = (this.time / DIRECTOR.orbitSecondsPerLap) * TAU + 0.5;
    this.wantPosition.set(
      Math.sin(angle) * DIRECTOR.orbitRadius,
      DIRECTOR.orbitHeight,
      Math.cos(angle) * DIRECTOR.orbitRadius,
    );
    // Lean toward wherever most people are.
    let x = 0;
    let z = 0;
    let n = 0;
    for (const r of this.view.visibleResidents()) {
      x += r.x;
      z += r.z;
      n++;
    }
    const lean = n > 0 ? 0.35 / n : 0;
    this.wantTarget.set(x * lean, 0.5, z * lean);
  }

  private frameFollow(subject: Resident, dt: number): void {
    // Include whoever they are closest to, so both sides of a duel are in shot.
    let rival: Resident | undefined;
    let nearest = 13;
    for (const r of this.view.visibleResidents()) {
      const d = Math.hypot(r.x - subject.x, r.z - subject.z);
      if (r !== subject && d < nearest) {
        nearest = d;
        rival = r;
      }
    }
    const share = rival ? 0.35 : 0;
    const x = subject.x + ((rival?.x ?? 0) - subject.x) * share;
    const z = subject.z + ((rival?.z ?? 0) - subject.z) * share;
    this.wantTarget.set(x, 1.1, z);

    const spread = rival ? clamp(nearest / 9, 0.85, 1.35) : 0.9;
    this.untilSightCheck -= dt;
    if (this.untilSightCheck <= 0) {
      this.untilSightCheck = 0.6;
      this.side = this.findClearSide(subject, rival, x, z, spread);
    }
    this.side += dt * 0.05;
    this.placeFollow(this.side, x, z, spread, this.wantPosition);
  }

  private placeFollow(side: number, x: number, z: number, spread: number, out: THREE.Vector3): void {
    const d = DIRECTOR.followDistance * spread;
    out.set(x + Math.sin(side) * d, DIRECTOR.followHeight * spread, z + Math.cos(side) * d);
  }

  /**
   * The angle with the clearest view, preferring to stay near the current one.
   * Checks both people and a little to either side, so that a roof can't fill
   * half the picture.
   */
  private findClearSide(
    subject: Resident, rival: Resident | undefined, x: number, z: number, spread: number,
  ): number {
    const from = new THREE.Vector3();
    let best = this.side;
    let bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const turn = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (TAU / 16);
      const side = this.side + turn;
      this.placeFollow(side, x, z, spread, from);
      const sees = (px: number, pz: number, y: number) =>
        sweepColliders(from, { x: px, y, z: pz }, 0.4, COLLIDERS) === null;
      // Sideways across the picture, seen from this angle.
      const ax = Math.cos(side) * 3.5;
      const az = -Math.sin(side) * 3.5;
      let score = -Math.abs(turn) * 0.35;
      if (sees(subject.x, subject.z, PLAYER.height)) score += 4;
      if (rival && sees(rival.x, rival.z, PLAYER.height)) score += 2;
      if (sees(x + ax, z + az, 2.5)) score += 1;
      if (sees(x - ax, z - az, 2.5)) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = side;
      }
    }
    return best;
  }
}
