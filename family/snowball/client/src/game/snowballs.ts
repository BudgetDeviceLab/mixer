/** Snowballs in flight. */
import * as THREE from 'three';
import { SNOWBALL } from '../../../shared/config.ts';
import type { Collider } from '../../../shared/colliders.ts';
import { lerp, type Vec3 } from '../../../shared/math.ts';
import type { ImpactEvent, PlayerId, ThrowEvent } from '../../../shared/protocol.ts';
import { snowballAt, sweepPlayer, sweepWorld, type Launch } from '../../../shared/simulation.ts';
import type { SnowBursts } from '../render/effects.ts';
import type { Quality } from '../render/quality.ts';

interface Flight {
  mesh: THREE.Mesh;
  /** Server's id, or null for our own throw that it hasn't confirmed yet. */
  id: number | null;
  seq: number;
  launch: Launch;
  age: number;
  position: Vec3;
  /** Thrown by this device, so shown instantly instead of slightly delayed. */
  mine: boolean;
  /** Offset that makes our own snowballs appear to leave the mitten. */
  fromHand: THREE.Vector3 | null;
  untilTrail: number;
}

/** People a locally predicted snowball might run into. */
export type Targets = Iterable<{ id: PlayerId; x: number; z: number; isProtected: boolean }>;

const geometry = new THREE.IcosahedronGeometry(SNOWBALL.radius, 2);
const HAND_BLEND_SECONDS = 0.22;

export class Snowballs {
  readonly group = new THREE.Group();
  /** The scenery that our own snowballs can hit. */
  colliders: readonly Collider[] = [];
  /** Called when one of our own touches something, and whom, if anyone. */
  onLanded: ((at: Vec3, target: PlayerId | null) => void) | null = null;
  private readonly flights: Flight[] = [];
  private readonly spare: THREE.Mesh[] = [];
  private readonly material = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x7f92bd });
  private readonly bursts: SnowBursts;
  private readonly quality: Quality;

  constructor(bursts: SnowBursts, quality: Quality) {
    this.bursts = bursts;
    this.quality = quality;
  }

  get count(): number {
    return this.flights.length;
  }

  /** Shows our own throw immediately, before the server has heard about it. */
  addMine(seq: number, launch: Launch, hand: THREE.Vector3): void {
    const { x, y, z } = launch.origin;
    const fromHand = hand.clone().sub(new THREE.Vector3(x, y, z));
    this.add({ id: null, seq, launch, mine: true, fromHand });
  }

  addOther(e: ThrowEvent, lateBySeconds: number): void {
    this.add({ id: e.id, seq: e.seq, launch: e, mine: false, fromHand: null }).age = lateBySeconds;
  }

  confirmMine(e: ThrowEvent): void {
    const flight = this.flights.find((f) => f.mine && f.seq === e.seq);
    if (flight) flight.id = e.id;
  }

  /** Removes a snowball the server says has landed. */
  land(e: ImpactEvent): void {
    const i = this.flights.findIndex((f) => f.id === e.id);
    if (i >= 0) this.remove(i);
    // If we already showed it bursting against scenery, once is enough.
    if (i >= 0 || e.hit) this.bursts.burst(e.point, e.hit ? 26 : 14, e.hit ? 1.25 : 0.9);
  }

  clear(): void {
    while (this.flights.length > 0) this.remove(0);
  }

  update(dt: number, targets: () => Targets): void {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i]!;
      const from = { ...f.position };
      f.age += dt;
      snowballAt(f.launch, f.age, f.position);

      // Normally the server decides when a snowball lands. The age and height
      // limits only tidy up strays.
      const stray = f.age > SNOWBALL.lifetime + 0.5 || f.position.y < -1;
      if (stray || (f.mine && this.landsLocally(f, from, targets()))) {
        this.remove(i);
        continue;
      }
      f.mesh.position.set(f.position.x, f.position.y, f.position.z);
      if (f.fromHand && f.age < HAND_BLEND_SECONDS) {
        f.mesh.position.addScaledVector(f.fromHand, (1 - f.age / HAND_BLEND_SECONDS) ** 2);
      }
      f.mesh.rotation.x += dt * 9;
      f.mesh.rotation.y += dt * 6;

      if (this.quality.snowballTrails) {
        f.untilTrail -= dt;
        if (f.untilTrail <= 0) {
          f.untilTrail = 0.03;
          this.bursts.trail(f.mesh.position);
        }
      }
    }
  }

  /**
   * Ends our own snowball the moment it visibly touches something, instead of
   * letting it sail on until the server's verdict arrives. Points still come
   * only from the server.
   */
  private landsLocally(f: Flight, from: Vec3, targets: Targets): boolean {
    const world = sweepWorld(from, f.position, this.colliders);
    const nearest = world?.t ?? Infinity;
    for (const p of targets) {
      if (p.isProtected) continue;
      const t = sweepPlayer(from, f.position, p.x, p.z);
      if (t === null || t >= nearest) continue;
      // The burst for hitting a person appears once the server confirms it.
      const { x, y, z } = f.position;
      this.onLanded?.({ x: lerp(from.x, x, t), y: lerp(from.y, y, t), z: lerp(from.z, z, t) }, p.id);
      return true;
    }
    if (!world) return false;
    this.bursts.burst(world.point, 14, 0.9);
    this.onLanded?.(world.point, null);
    return true;
  }

  private add(f: Pick<Flight, 'id' | 'seq' | 'launch' | 'mine' | 'fromHand'>): Flight {
    let mesh = this.spare.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(geometry, this.material);
      mesh.scale.setScalar(this.quality.snowballScale);
      mesh.castShadow = this.quality.shadowMapSize > 0;
      this.group.add(mesh);
    }
    mesh.visible = true;
    const flight: Flight = { ...f, mesh, age: 0, position: { ...f.launch.origin }, untilTrail: 0.05 };
    this.flights.push(flight);
    return flight;
  }

  private remove(i: number): void {
    const [f] = this.flights.splice(i, 1);
    f!.mesh.visible = false;
    this.spare.push(f!.mesh);
  }
}
