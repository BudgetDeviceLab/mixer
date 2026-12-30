/**
 * Playing in first person: turns thumbs into inputs and draws what follows. The
 * same code runs the real game, where inputs also go to the server, and the
 * training, where nobody else is involved.
 */
import * as THREE from 'three';
import { ARENA, DT, PLAYER, SNOWBALL } from '../../../shared/config.ts';
import type { Look } from '../../../shared/look.ts';
import type { Vec3 } from '../../../shared/math.ts';
import type { JoinResponse, PlayerId, Victory } from '../../../shared/protocol.ts';
import type { Rules } from '../../../shared/rules.ts';
import {
  launchSnowball, snowballAt, sweepPlayer, sweepWorld, type PlayerInput,
} from '../../../shared/simulation.ts';
import { LESSON } from '../../../shared/world.ts';
import { DebugOverlay } from '../game/debug.ts';
import { keepAwake } from '@codemixer/networking/client/keepAwake';
import { GameView, type HitEvent, type Place } from '../game/view.ts';
import type { Connection } from '../net/connection.ts';
import { expressionAfter } from '../render/character.ts';
import { facesOf } from '../render/faces.ts';
import { QUALITY } from '../render/quality.ts';
import { Controls } from './controls.ts';
import { offerFullscreen } from '@codemixer/networking/client/fullscreen';
import { Hands } from './hands.ts';
import { Hud } from './hud.ts';
import { Layout } from './layout.ts';
import { Prediction } from './prediction.ts';
import { Training } from './training.ts';
import { VictoryScreen } from './victory.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Game {
  private readonly socket: Connection;
  private readonly root = $('game');
  private readonly view: GameView;
  private readonly layout: Layout;
  private readonly controls: Controls;
  private readonly hud = new Hud();
  private readonly debug: DebugOverlay;
  private hands: Hands | null = null;
  private prediction: Prediction | null = null;
  private training: Training | null = null;
  private readonly victoryScreen: VictoryScreen;
  /** Someone has won, so nobody can move for now. */
  private celebrating = false;
  /** Knocked out, so only watching until the next game. */
  private out = false;
  /** Whether the player can move, which is unless either of those is true. */
  private inControl = false;
  private rules!: Rules;
  private choices: Rules[] = [];
  private me: PlayerId = 0;
  private seq = 0;
  private running = false;
  private lastFrame = 0;
  /** Time passed since the last fixed simulation step, in seconds. */
  private owed = 0;
  private shake = 0;
  private untilReticle = 0;
  /** Whether throwing now would probably hit someone. */
  private onTarget = false;
  private hitAt = -Infinity;
  private threwAt = -Infinity;
  private readonly eye = { x: 0, z: 0 };
  /** Where round the village someone knocked out is watching from, in radians. */
  private orbit = 0;

  constructor(socket: Connection) {
    this.socket = socket;
    this.victoryScreen = new VictoryScreen((rules) => socket.emit('playAgain', rules));
    this.view = new GameView($<HTMLCanvasElement>('view'), QUALITY.phone, {
      forTelevision: false,
      fov: 62,
      // On the left, with the words beside it.
      trophy: { x: 0.27, y: 0.5, height: 0.8 },
      events: {
        hit: (e) => this.onHit(e),
        rosterChanged: () => {
          const players = [...this.view.roster.values()];
          this.hud.setScore(this.view.roster.get(this.me)?.score ?? 0);
          this.hud.setStanding(players.filter((p) => !p.out).length);
        },
        victory: (v) => this.celebrate(v),
        newGame: (rules) => {
          this.rules = rules;
          this.setOut(false);
          this.hud.clearToasts();
          this.hud.toast('New game!');
          this.announceRules();
        },
      },
    });
    this.view.camera.rotation.order = 'YXZ';

    this.layout = new Layout(this.root, () => {
      this.view.resize(this.layout.width, this.layout.height);
      this.controls?.restStick();
    });
    this.controls = new Controls(
      { root: this.root, stick: $('stick'), knob: $('stick-knob'), throwButton: $('throw') },
      this.layout,
    );
    this.debug = new DebugOverlay(this.root, socket, this.view);

    offerFullscreen($('fullscreen'));
    this.view.listen(socket);
    socket.on('snapshot', (s) => {
      const mine = s.players.find((p) => p[0] === this.me);
      if (mine) this.prediction?.reconcile(mine);
    });
    keepAwake();
  }

  /** Builds the village, which takes a while, ready for `begin`. */
  prepare(): void {
    this.view.goTo('village');
  }

  /** Called on first joining and again after every reconnection. */
  begin({ you, spawn, roster, t, rules, victory }: JoinResponse & { ok: true }, choices: Rules[]): void {
    const info = roster.find((p) => p.id === you)!;
    this.me = you;
    this.rules = rules;
    this.choices = choices;
    this.start('village', spawn, info);
    this.view.begin(roster, t, you, victory);
    this.setOut(info.out);
    this.hud.setName(info.name);
    this.hud.setFaces(facesOf(info, (photos) => this.hud.setFaces(photos)));
    if (victory) return;
    this.hud.toast(this.layout.sideways ? 'Turn your phone sideways!' : `Welcome, ${info.name}!`);
    this.announceRules();
  }

  private announceRules(): void {
    this.hud.toast(`${this.rules.name}: ${this.rules.goal}`);
  }

  /** Teaches the controls in private, then calls `finished`. */
  practice(look: Look, finished: () => void): void {
    this.start('practice', LESSON.start, look);
    this.view.begin([], 0, null);
    this.training = new Training(this.view, this.hud, finished);
    if (this.layout.sideways) this.hud.toast('Turn your phone sideways!');
  }

  private start(place: Place, spawn: { x: number; z: number; yaw: number }, look: Look): void {
    this.training?.dispose();
    this.training = null;
    this.celebrating = false;
    this.setOut(false);
    this.view.goTo(place);
    this.prediction = new Prediction(spawn, this.view.snowballs.colliders);
    this.seq = 0;
    this.owed = 0;
    if (this.hands) this.view.camera.remove(this.hands.group);
    this.hands = new Hands(look);
    this.view.camera.add(this.hands.group);
    this.layout.update();
    this.controls.start(spawn.yaw);
    this.inControl = true;
    if (!this.running) {
      this.running = true;
      this.lastFrame = performance.now();
      requestAnimationFrame(this.frame);
    }
  }

  pause(): void {
    this.running = false;
    this.controls.stop();
  }

  private readonly frame = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const now = performance.now();
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
    this.lastFrame = now;

    this.controls.update();
    if (this.inControl) this.owed += dt;
    while (this.owed >= DT) {
      this.owed -= DT;
      this.step(now);
    }
    if (this.out) this.watchFromAbove(dt);
    else this.placeCamera(dt);
    this.view.update(dt, now);
    this.updateReticle(dt);
    this.training?.update(dt, this.prediction!.body, this.controls.yaw, this.onTarget);
    this.hud.setExpression(expressionAfter((now - this.hitAt) / 1000, (now - this.threwAt) / 1000));
    this.view.render();
    this.debug.frame(now);
  };

  /** One fixed step: tell the server what we're doing, and do it right away. */
  private step(now: number): void {
    const prediction = this.prediction!;
    const { controls } = this;
    const input: PlayerInput = {
      seq: ++this.seq,
      moveX: controls.moveX,
      moveZ: controls.moveZ,
      yaw: controls.yaw,
      pitch: controls.pitch,
      fire: controls.wantsToThrow(now),
      viewTime: this.view.timeline.renderTime(now),
    };
    if (!this.training) {
      this.socket.emit('input', [
        input.seq, input.moveX, input.moveZ, input.yaw, input.pitch, input.fire ? 1 : 0, input.viewTime,
      ]);
    }
    if (prediction.apply(input)) {
      controls.threw();
      this.threwAt = now;
      this.view.snowballs.addMine(
        input.seq, launchSnowball(prediction.body), this.hands!.ballPosition(new THREE.Vector3()),
      );
      this.hands!.throwSnowball();
    }
    this.hud.setReady(1 - prediction.body.cooldown / SNOWBALL.cooldown);
  }

  private placeCamera(dt: number): void {
    const prediction = this.prediction!;
    prediction.position(this.owed / DT, dt, this.eye);
    const { camera } = this.view;
    camera.position.set(this.eye.x, PLAYER.eyeHeight, this.eye.z);
    camera.rotation.set(this.controls.pitch, this.controls.yaw, 0);
    if (this.shake > 0.001) {
      this.shake *= Math.exp(-dt * 7);
      camera.rotation.x += (Math.random() - 0.5) * this.shake * 0.12;
      camera.rotation.z += (Math.random() - 0.5) * this.shake * 0.16;
    }
    const { vx, vz } = prediction.body;
    const widthAtOneMetre = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    this.hands!.update(dt, Math.hypot(vx, vz), widthAtOneMetre / 2);
  }

  /** Drifts round the village, looking down on those still in the fight. */
  private watchFromAbove(dt: number): void {
    this.orbit += dt * 0.07;
    const { camera } = this.view;
    const reach = ARENA.size * 0.4;
    const seat = new THREE.Vector3(Math.sin(this.orbit) * reach, ARENA.size * 0.25, Math.cos(this.orbit) * reach);
    camera.position.lerp(seat, 1 - Math.exp(-dt * 1.5));
    camera.lookAt(0, 0, 0);
  }

  /** Stops play and shows the winner, or carries on once that's over. */
  private celebrate(victory: Victory | null): void {
    this.celebrating = victory !== null;
    if (victory) {
      this.hud.clearToasts();
      navigator.vibrate?.([80, 60, 80, 60, 200]);
    }
    this.updateControl();
    this.victoryScreen.show(victory, this.me, this.rules, this.choices);
  }

  private setOut(out: boolean): void {
    if (out && !this.out) this.orbit = Math.atan2(this.eye.x, this.eye.z);
    this.out = out;
    this.hud.setOut(out);
    this.updateControl();
  }

  /** Takes the controls away, or gives them back, when that has changed. */
  private updateControl(): void {
    const inControl = !this.celebrating && !this.out;
    if (inControl === this.inControl || !this.prediction) return;
    this.inControl = inControl;
    this.owed = 0;
    if (inControl) {
      // The server has everyone stand still meanwhile, so do the same.
      this.prediction.rest();
      this.controls.start(this.controls.yaw);
    } else {
      this.controls.stop();
    }
    this.hands!.group.visible = inControl;
  }

  private onHit(e: HitEvent): void {
    const name = (id: PlayerId) => this.view.roster.get(id)?.name ?? 'Someone';
    const { forHitting, forBeingHit } = this.rules;
    if (e.hit.target === this.me) {
      this.hud.splat();
      this.hud.toast(e.hit.out
        ? `${name(e.owner)} knocked you out!`
        : `${name(e.owner)} got you!${forBeingHit ? `  −${-forBeingHit}` : ''}`, 'bad');
      if (e.hit.out) this.setOut(true);
      this.shake = 1;
      this.hitAt = performance.now();
      navigator.vibrate?.(120);
    } else if (e.owner === this.me) {
      this.hud.toast(e.hit.out
        ? `You knocked out ${name(e.hit.target)}!`
        : `You hit ${name(e.hit.target)}!${forHitting ? `  +${forHitting}` : ''}`, 'good');
    }
  }

  /** Lights up the reticle when throwing now would probably hit someone. */
  private updateReticle(dt: number): void {
    this.untilReticle -= dt;
    if (this.untilReticle > 0) return;
    this.untilReticle = 0.08;
    const { body } = this.prediction!;
    const launch = launchSnowball({ x: body.x, z: body.z, yaw: this.controls.yaw, pitch: this.controls.pitch });
    const { colliders } = this.view.snowballs;
    const step = 1 / 20;
    let from: Vec3 = { ...launch.origin };
    let likely = false;
    for (let t = step; t < 1.3 && !likely; t += step) {
      const to = snowballAt(launch, t, { x: 0, y: 0, z: 0 });
      const world = sweepWorld(from, to, colliders);
      for (const r of this.view.targets()) {
        // Allow for where they'll have run to by the time it gets there.
        const hit = sweepPlayer(from, to, r.x + r.vx * t, r.z + r.vz * t);
        if (hit !== null && hit <= (world?.t ?? 1)) likely = true;
      }
      if (world) break;
      from = to;
    }
    this.onTarget = likely;
    this.hud.setLikelyHit(likely);
  }
}
