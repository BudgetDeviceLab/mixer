/**
 * Teaches moving, aiming and throwing in a private clearing. Everything the
 * player does works exactly as in the real game (see game.ts); this adds the
 * things to do it to, and the instructions. The server isn't involved.
 */
import * as THREE from 'three';
import type { Vec3 } from '../../../shared/math.ts';
import { LESSON, SNOWMAN } from '../../../shared/world.ts';
import type { GameView, Target } from '../game/view.ts';
import { Builder } from '../render/builder.ts';
import { QUALITY } from '../render/quality.ts';
import { glowSprite } from '../render/sky.ts';
import { buildPresent, buildSnowman } from '../render/village.ts';
import type { Hud } from './hud.ts';
import { LESSON_COUNT, Lessons, turnToward, type Lesson } from './lessons.ts';
import { chime, fanfare } from './sounds.ts';

const $ = (id: string) => document.getElementById(id)!;

const thumbs = matchMedia('(pointer: coarse)').matches;
const INSTRUCTIONS: Record<Lesson, string> = {
  move: thumbs
    ? 'Use your left thumb to move toward the glowing Christmas present.'
    : 'Use W A S D or the arrow keys to move toward the glowing Christmas present.',
  aim: thumbs
    ? 'Drag with your right thumb to look around and aim at the snowman.'
    : 'Click, then use the mouse to look around and aim at the snowman.',
  throw: thumbs
    ? 'Tap the snowball button to hit the snowman!'
    : 'Click, or press the space bar, to hit the snowman!',
  done: "Great shot! You're ready for the real thing.",
};
const NUMBER: Record<Lesson, number> = { move: 1, aim: 2, throw: 3, done: LESSON_COUNT + 1 };

/** How long to enjoy the congratulations. */
const FINISH_SECONDS = 2.4;
/** Further round than this and the goal may be off the edge of the screen. */
const OUT_OF_SIGHT = 0.55;

/** Players have ids from 1 up, so this can't be mistaken for one. */
const SNOWMAN_ID = -1;

export class Training {
  readonly target: Target = {
    id: SNOWMAN_ID, x: LESSON.snowman.x, z: LESSON.snowman.z, vx: 0, vz: 0, isProtected: false,
  };
  private readonly lessons = new Lessons();
  private readonly view: GameView;
  private readonly hud: Hud;
  private readonly finished: () => void;
  private readonly scenery = new THREE.Group();
  private readonly present = new THREE.Group();
  private readonly snowman = new THREE.Group();
  private readonly marker = new THREE.Group();
  private readonly arrow: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private time = 0;
  /** Seconds. Starts out long enough ago for the snowman to be standing still. */
  private sinceHit = 99;
  private ending = 0;

  constructor(view: GameView, hud: Hud, finished: () => void) {
    this.view = view;
    this.hud = hud;
    this.finished = finished;

    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    const bright = new THREE.MeshBasicMaterial({ color: 0xffd34d, fog: false });
    const make = (build: (b: Builder) => void) => {
      const b = new Builder(QUALITY.phone.detail);
      build(b);
      return new THREE.Mesh(b.buildSolid(), solid);
    };

    this.present.add(
      make((b) => buildPresent(b, { x: 0, z: 0, rot: 0.5, size: 1, height: 0.9, paper: 0xffb703, ribbon: 0xd62839 })),
      glowSprite(0xffd34d, 4.5, 0.75),
    );
    this.present.position.set(LESSON.present.x, 0, LESSON.present.z);
    this.present.children[1]!.position.y = 0.6;

    const { x, z, rot, scarf } = LESSON.snowman;
    this.snowman.add(make((b) => buildSnowman(b, { x: 0, z: 0, rot: 0, scarf })));
    this.snowman.position.set(x, 0, z);
    this.snowman.rotation.y = rot;

    // Points out whatever the current lesson is about.
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 4).rotateX(Math.PI), bright);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), bright);
    this.ring.position.y = 0.06;
    this.marker.add(this.arrow, this.ring);

    this.scenery.add(this.present, this.snowman, this.marker);
    view.scene.add(this.scenery);
    view.dummy = this.target;
    view.snowballs.onLanded = (at, target) => this.landed(at, target !== null);
    $('training').hidden = false;
    $('skip-training').onpointerup = finished;
    this.showLesson();
  }

  /** `aimed` is whether a snowball thrown now would hit the snowman. */
  update(dt: number, at: { x: number; z: number }, yaw: number, aimed: boolean): void {
    this.time += dt;
    const { lessons } = this;
    const lesson = lessons.current;
    if (lessons.update(dt, at, aimed)) {
      if (lesson === 'move') {
        this.view.bursts.burst({ x: LESSON.present.x, y: 0.7, z: LESSON.present.z }, 40, 1.3);
        this.present.visible = false;
      }
      chime();
      this.showLesson();
    }

    const wave = Math.sin(this.time * 4);
    this.present.position.y = 0.12 + wave * 0.08;
    this.present.rotation.y = this.time * 0.8;
    const height = lessons.current === 'move' ? 2.2 : SNOWMAN.height + 1.1;
    this.marker.position.set(lessons.goal.x, 0, lessons.goal.z);
    this.marker.visible = lessons.current !== 'done';
    this.arrow.position.y = height + wave * 0.16;
    this.arrow.rotation.y = this.time * 2;
    this.ring.scale.setScalar(1.15 + wave * 0.12);

    // A good hit sets the snowman rocking.
    this.sinceHit += dt;
    this.snowman.rotation.x = -Math.sin(this.sinceHit * 13) * 0.5 * Math.exp(-this.sinceHit * 2.6);

    const turn = turnToward(at, yaw, lessons.goal);
    const lost = lessons.current !== 'done' && Math.abs(turn) > OUT_OF_SIGHT;
    $('look-left').hidden = !(lost && turn > 0);
    $('look-right').hidden = !(lost && turn < 0);
  }

  private landed(at: Vec3, hit: boolean): void {
    if (!hit) {
      if (this.lessons.current === 'throw') this.hud.toast('So close! Try again.');
      return;
    }
    this.sinceHit = 0;
    this.view.bursts.burst(at, 60, 1.6);
    if (!this.lessons.hitSnowman()) return;
    fanfare();
    navigator.vibrate?.([60, 40, 60]);
    this.showLesson();
    this.ending = window.setTimeout(this.finished, FINISH_SECONDS * 1000);
  }

  private showLesson(): void {
    const { current } = this.lessons;
    $('game').dataset.lesson = current;
    $('lesson-text').textContent = INSTRUCTIONS[current];
    $('lesson-dots').replaceChildren(
      ...Array.from({ length: LESSON_COUNT }, (_, i) => {
        const dot = document.createElement('i');
        dot.classList.toggle('done', i + 1 < NUMBER[current]);
        dot.classList.toggle('now', i + 1 === NUMBER[current]);
        return dot;
      }),
    );
    // Restarts the animation, so that a change of instructions catches the eye.
    const card = $('lesson');
    card.classList.remove('new');
    void card.offsetWidth;
    card.classList.add('new');
  }

  dispose(): void {
    clearTimeout(this.ending);
    this.view.dummy = null;
    this.view.snowballs.onLanded = null;
    this.view.scene.remove(this.scenery);
    this.scenery.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    $('training').hidden = true;
    delete $('game').dataset.lesson;
  }
}
