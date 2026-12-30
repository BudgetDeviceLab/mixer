/**
 * The living village: scene, characters, snowballs and effects, kept in step
 * with the server. Both the phone and the television build on this, adding only
 * their own camera and overlays.
 */
import * as THREE from 'three';
import type { ImpactEvent, PlayerId, PlayerInfo, Victory } from '../../../shared/protocol.ts';
import type { Rules } from '../../../shared/rules.ts';
import { COLLIDERS, PRACTICE, PRACTICE_COLLIDERS, WORLD } from '../../../shared/world.ts';
import type { Connection } from '../net/connection.ts';
import { Timeline, type Pose } from '../net/timeline.ts';
import { Character } from '../render/character.ts';
import { SnowBursts, Snowfall } from '../render/effects.ts';
import { forgetPhotos } from '../render/faces.ts';
import type { Detail } from '../render/pace.ts';
import type { Quality } from '../render/quality.ts';
import { createSky, HORIZON } from '../render/sky.ts';
import { createOutskirts, createScenery, type Scenery } from '../render/village.ts';
import { Celebration, type Framing } from './celebration.ts';
import { createColliderView } from './colliderView.ts';
import { Snowballs } from './snowballs.ts';

const PLACES = {
  village: { world: WORLD, colliders: COLLIDERS },
  // The snowman there is a moving part, drawn by training.ts.
  practice: { world: { ...PRACTICE, snowmen: [] }, colliders: PRACTICE_COLLIDERS },
};
export type Place = keyof typeof PLACES;

/** Someone else in the village, as currently drawn on this screen. */
export interface Resident extends Pose {
  id: PlayerId;
  character: Character;
  visible: boolean;
}

/** Something a snowball can hit, besides scenery. */
export type Target = Pick<Resident, 'id' | 'x' | 'z' | 'vx' | 'vz' | 'isProtected'>;

export type HitEvent = ImpactEvent & { hit: NonNullable<ImpactEvent['hit']> };

export interface ViewEvents {
  /** Someone was hit, at the moment it appears on screen. */
  hit?(e: HitEvent): void;
  throw?(owner: PlayerId): void;
  /** Names or scores changed. */
  rosterChanged?(): void;
  /** Someone won, or the celebration is over (null). */
  victory?(v: Victory | null): void;
  /** Everyone starts again, perhaps with other rules. */
  newGame?(rules: Rules): void;
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly timeline = new Timeline();
  readonly roster = new Map<PlayerId, PlayerInfo>();
  readonly residents = new Map<PlayerId, Resident>();
  readonly snowballs: Snowballs;
  readonly bursts: SnowBursts;
  /** This device's own player, who isn't drawn. Null on the television. */
  me: PlayerId | null = null;
  /** Takes the place of other players while practicing. */
  dummy: Target | null = null;

  private readonly quality: Quality;
  private readonly forTelevision: boolean;
  private readonly events: ViewEvents;
  private readonly framing: Framing;
  private scenery: Scenery | null = null;
  private place: Place | null = null;
  private celebration: Celebration | null = null;
  /** The latest win the server has told us of, perhaps not on screen yet. */
  private victory: Victory | null = null;
  private readonly snowfall: Snowfall;
  private pixelHeight = 1;
  private size = { width: 1, height: 1 };
  private detail: Detail = { lamps: true, scale: 1 };
  private time = 0;

  constructor(
    canvas: HTMLCanvasElement,
    quality: Quality,
    options: { forTelevision: boolean; fov: number; trophy: Framing; events: ViewEvents },
  ) {
    this.quality = quality;
    this.forTelevision = options.forTelevision;
    this.framing = options.trophy;
    this.events = options.events;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(options.fov, 1, options.forTelevision ? 0.5 : 0.08, 500);
    this.scene.add(this.camera);

    this.scene.fog = new THREE.Fog(HORIZON, 45, 190);
    this.addLights();
    this.scene.add(createSky());
    this.scene.add(createOutskirts(quality));

    this.bursts = new SnowBursts(quality);
    this.snowballs = new Snowballs(this.bursts, quality);
    this.snowfall = new Snowfall(quality, options.forTelevision ? 60 : 24);
    this.scene.add(this.bursts.mesh, this.snowballs.group, this.snowfall.points);
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xb9ccff, 0x8d9cc9, 2.1));
    const moon = new THREE.DirectionalLight(0xdde6ff, 1.7);
    moon.position.set(24, 38, -30);
    if (this.quality.shadowMapSize > 0) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      moon.castShadow = true;
      moon.shadow.mapSize.setScalar(this.quality.shadowMapSize);
      const c = moon.shadow.camera;
      c.left = c.bottom = -36;
      c.right = c.top = 36;
      c.near = 1;
      c.far = 110;
      moon.shadow.normalBias = 0.06;
      moon.shadow.intensity = 0.75;
    }
    this.scene.add(moon);
    // Fills in the sides facing away from the moon with a little sunset.
    const dusk = new THREE.DirectionalLight(0xffb59e, 0.7);
    dusk.position.set(-30, 14, 22);
    this.scene.add(dusk);
  }

  /** Builds the scenery for a place, unless already there. */
  goTo(place: Place): void {
    if (place === this.place) return;
    this.place = place;
    if (this.scenery) {
      this.scene.remove(this.scenery.group);
      this.scenery.dispose();
    }
    const { world, colliders } = PLACES[place];
    this.scenery = createScenery(world, colliders, this.quality);
    if (new URLSearchParams(location.search).has('colliders')) {
      this.scenery.group.add(createColliderView(colliders));
    }
    this.scene.add(this.scenery.group);
    this.showLamps();
    this.snowballs.colliders = colliders;
  }

  /** Subscribes to live game traffic. */
  listen(socket: Connection): void {
    socket.on('snapshot', (s) => this.timeline.push(s, performance.now()));
    socket.on('player', (info) => {
      this.setPlayer(info);
      this.events.rosterChanged?.();
    });
    socket.on('left', (id) => {
      const gone = this.residents.get(id);
      if (gone?.visible) this.bursts.burst({ x: gone.x, y: 1, z: gone.z }, 30);
      this.roster.delete(id);
      this.dropCharacter(id);
      this.events.rosterChanged?.();
    });
    socket.on('throw', (e) => {
      if (e.owner === this.me) {
        this.snowballs.confirmMine(e);
        return;
      }
      this.timeline.schedule(e.t, () => {
        const late = this.timeline.renderTime(performance.now()) - e.t;
        this.snowballs.addOther(e, Math.max(0, late) / 1000);
        this.residents.get(e.owner)?.character.throwSnowball();
        this.events.throw?.(e.owner);
      });
    });
    socket.on('impact', (e) => {
      // Our own snowballs are shown without delay, so their results are too.
      if (e.owner === this.me) this.showImpact(e);
      else this.timeline.schedule(e.t, () => this.showImpact(e));
    });
    socket.on('victory', (v) => {
      this.victory = v;
      // Let the winning snowball be seen to land first.
      this.timeline.schedule(v.t, () => this.victory === v && this.celebrate(v));
    });
    socket.on('newGame', (rules) => {
      for (const p of this.roster.values()) Object.assign(p, { score: rules.startingPoints, out: false });
      this.celebrate(null);
      this.events.newGame?.(rules);
      this.events.rosterChanged?.();
    });
  }

  /** Starts afresh with the state sent on joining or watching. */
  begin(roster: PlayerInfo[], serverTime: number, me: PlayerId | null, victory: Victory | null = null): void {
    for (const id of [...this.residents.keys()]) this.dropCharacter(id);
    this.roster.clear();
    this.snowballs.clear();
    this.timeline.reset();
    this.timeline.sync(serverTime, performance.now());
    this.me = me;
    for (const info of roster) this.setPlayer(info);
    this.events.rosterChanged?.();
    this.celebrate(victory);
  }

  /** Shows the winner's trophy, or puts it away. */
  private celebrate(victory: Victory | null): void {
    this.victory = victory;
    this.celebration?.dispose();
    this.celebration = victory && new Celebration(victory.standings[0]!, this.quality, this.framing);
    if (victory) this.snowballs.clear();
    this.events.victory?.(victory);
  }

  private setPlayer(info: PlayerInfo): void {
    const before = this.roster.get(info.id);
    this.roster.set(info.id, info);
    if (info.id === this.me) return;
    if (this.residents.has(info.id)) {
      const looksTheSame = before?.name === info.name && before.color === info.color &&
        before.costume === info.costume && before.photos === info.photos;
      if (looksTheSame) return;
      this.dropCharacter(info.id);
    }
    if (before?.photos && before.photos !== info.photos) forgetPhotos(before.photos);
    const character = new Character(info, this.quality, this.forTelevision ? 'tv' : 'phone');
    character.group.visible = false;
    this.scene.add(character.group);
    this.residents.set(info.id, {
      id: info.id, character, visible: false,
      x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, isProtected: false,
    });
  }

  private dropCharacter(id: PlayerId): void {
    const resident = this.residents.get(id);
    if (!resident) return;
    this.scene.remove(resident.character.group);
    resident.character.dispose();
    this.residents.delete(id);
  }

  private showImpact(e: ImpactEvent): void {
    const { hit } = e;
    this.snowballs.land(e);
    if (!hit) return;
    const target = this.residents.get(hit.target);
    target?.character.getHit();
    // Knocked out in a big puff of snow.
    if (hit.out && target?.visible) this.bursts.burst({ x: target.x, y: 1, z: target.z }, 60, 1.6);
    this.residents.get(e.owner)?.character.cheer();
    const owner = this.roster.get(e.owner);
    if (owner) owner.score = hit.score;
    const targetInfo = this.roster.get(hit.target);
    if (targetInfo) Object.assign(targetInfo, { score: hit.targetScore, out: hit.out });
    this.events.hit?.({ ...e, hit });
    this.events.rosterChanged?.();
  }

  /** `width` and `height` are in CSS pixels. */
  resize(width: number, height: number): void {
    this.size = { width, height };
    const ratio = Math.min(window.devicePixelRatio, this.quality.maxPixelRatio) * this.detail.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.pixelHeight = height * ratio;
  }

  /** Makes the picture simpler, or better again, to suit the graphics chip. */
  setDetail(detail: Detail): void {
    this.detail = detail;
    this.showLamps();
    this.resize(this.size.width, this.size.height);
  }

  private showLamps(): void {
    for (const lamp of this.scenery?.lamps ?? []) lamp.visible = this.detail.lamps;
  }

  /** Moves everyone to where they should be this frame. */
  update(dt: number, now: number): void {
    this.time += dt;
    const renderTime = this.timeline.renderTime(now);
    this.timeline.runDueEvents(renderTime);

    for (const r of this.residents.values()) {
      r.visible = this.timeline.pose(r.id, renderTime, r) !== null;
      const { group } = r.character;
      // New arrivals flicker while they can't be hit.
      group.visible = r.visible && (!r.isProtected || Math.sin(now * 0.025) > -0.3);
      if (!r.visible) continue;
      group.position.set(r.x, 0, r.z);
      group.rotation.y = r.yaw;
      r.character.update(dt, Math.hypot(r.vx, r.vz), r.pitch, this.camera);
    }
    this.snowballs.update(dt, () => this.targets());
    this.bursts.update(dt);
    this.scenery?.update(this.time);
    this.celebration?.update(dt);
  }

  *targets(): Generator<Target> {
    if (this.dummy) yield this.dummy;
    else yield* this.visibleResidents();
  }

  *visibleResidents(): Generator<Resident> {
    for (const r of this.residents.values()) if (r.visible) yield r;
  }

  render(): void {
    this.snowfall.update(this.time, this.camera, this.pixelHeight);
    this.renderer.render(this.scene, this.camera);
    this.celebration?.render(this.renderer);
  }
}
