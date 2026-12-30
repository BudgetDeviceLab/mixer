import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Lessons, turnToward } from '../client/src/player/lessons.ts';
import { NavGrid } from '../server/bots/nav.ts';
import { sweepColliders } from '../shared/colliders.ts';
import { DT } from '../shared/config.ts';
import { yawToward } from '../shared/math.ts';
import { launchSnowball, pitchToHit, snowballAt, stepPlayer, sweepPlayer } from '../shared/simulation.ts';
import { LESSON, PRACTICE_COLLIDERS } from '../shared/world.ts';
import { body, input } from './helpers.ts';

const { start, present, snowman } = LESSON;

describe('lessons', () => {
  test('come in order, each once its goal is met', () => {
    const lessons = new Lessons();
    assert.equal(lessons.update(DT, start, true), false, 'aiming is not what was asked');
    assert.equal(lessons.hitSnowman(), false, 'nor is throwing');
    assert.equal(lessons.goal, present);
    assert.equal(lessons.update(DT, { x: present.x, z: present.z + 1 }, false), true);
    assert.equal(lessons.current, 'aim');
    assert.equal(lessons.goal, snowman);

    // Sweeping past doesn't count, however often.
    for (let i = 0; i < 40; i++) assert.equal(lessons.update(0.1, present, i % 3 !== 0), false);
    for (let i = 0; i < 4 && lessons.current === 'aim'; i++) lessons.update(0.1, present, true);
    assert.equal(lessons.current, 'throw');
    assert.equal(lessons.hitSnowman(), true);
    assert.equal(lessons.current, 'done');
    assert.equal(lessons.hitSnowman(), false, 'only congratulated once');
  });

  test('hitting the snowman while still learning to aim is good enough', () => {
    const lessons = new Lessons();
    lessons.update(DT, present, false);
    assert.equal(lessons.hitSnowman(), true);
  });

  test('knows which way to turn', () => {
    const at = { x: 0, z: 0 };
    assert.ok(turnToward(at, 0, { x: -5, z: -5 }) > 0, 'left');
    assert.ok(turnToward(at, 0, { x: 5, z: -5 }) < 0, 'right');
    assert.equal(turnToward(at, 0, { x: 0, z: -5 }), 0);
  });
});

describe('the practice area', () => {
  const nav = new NavGrid(PRACTICE_COLLIDERS);

  test('walking straight ahead leads to the present, in a few seconds', () => {
    const b = body(start);
    let seconds = 0;
    while (Math.hypot(b.x - present.x, b.z - present.z) > present.reach && seconds < 10) {
      stepPlayer(b, input({ moveZ: 1, yaw: start.yaw }), PRACTICE_COLLIDERS);
      seconds += DT;
    }
    assert.ok(seconds < 3, `${seconds} s`);
  });

  test('the snowman can be hit from there, but takes some turning to see', () => {
    const from = { ...present, yaw: yawToward(snowman.x - present.x, snowman.z - present.z) };
    assert.ok(Math.abs(from.yaw - start.yaw) > 0.7);
    const distance = Math.hypot(snowman.x - from.x, snowman.z - from.z);
    const launch = launchSnowball({ ...from, pitch: pitchToHit(distance, 1.2)! });
    const others = PRACTICE_COLLIDERS.filter((c) => Math.hypot(c.x - snowman.x, c.z - snowman.z) > 0.01);
    let at = { ...launch.origin };
    for (let t = DT; t < 2; t += DT) {
      const next = snowballAt(launch, t, { x: 0, y: 0, z: 0 });
      assert.equal(sweepColliders(at, next, 0.15, others), null, 'something is in the way');
      if (sweepPlayer(at, next, snowman.x, snowman.z) !== null) return;
      at = next;
    }
    assert.fail('missed');
  });

  test('is closed off, with no dead ends inside', () => {
    const home = nav.path(start, present).length > 0 && [...nav.open.keys()].find((i) => {
      const p = nav.centre(i);
      return Math.hypot(p.x - start.x, p.z - start.z) < 0.8;
    })!;
    const inside = nav.reachableFrom(home as number);
    for (const i of inside) {
      const p = nav.centre(i);
      assert.ok(Math.hypot(p.x, p.z) < 15, `wandered off to ${p.x}, ${p.z}`);
    }
    assert.ok(inside.size > 150, `only ${inside.size} squares to walk on`);
  });
});
