/** Adapting the television's picture to the graphics chip. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, type Gpu } from '../client/src/render/pace.ts';

/** A chip that draws one frame at a time, each taking as long as its level says. */
function television(refreshMs: number, costs: number[]) {
  let now = 0;
  let busyUntil = 0;
  let worstDelay = 0;
  let drawn = 0;
  const changes: number[] = [];
  const gpu: Gpu<number> = {
    mark() {
      busyUntil = Math.max(busyUntil, now) + costs[pace.level]!;
      worstDelay = Math.max(worstDelay, busyUntil - now);
      return busyUntil;
    },
    isDone: (at) => at <= now,
  };
  const pace: Pace<number> = new Pace(gpu, costs.length, (level) => changes.push(level));
  return {
    pace, costs, changes,
    /** Returns the frames per second and the worst delay in that time. */
    watch(seconds: number) {
      worstDelay = drawn = 0;
      for (const end = now + seconds * 1000; now < end; now += refreshMs) {
        if (!pace.ready(now)) continue;
        drawn++;
        pace.drawn(now);
      }
      return { fps: drawn / seconds, worstDelay };
    },
  };
}

test('a fast computer always gets the best picture, whatever its screen', () => {
  for (const refresh of [1000 / 30, 1000 / 60, 1000 / 120]) {
    const tv = television(refresh, [10, 5, 3]);
    const { fps } = tv.watch(60);
    assert.deepEqual(tv.changes, []);
    // This chip can draw 100 a second at most.
    assert.ok(fps > 0.99 * Math.min(100, 1000 / refresh), `${fps} fps`);
  }
});

test('a slow one gets a simpler picture within seconds, and never falls far behind', () => {
  const tv = television(1000 / 30, [116, 60, 40, 25, 15]);
  assert.ok(tv.watch(6).worstDelay <= 2 * 116);
  assert.equal(tv.pace.level, 3);
  const { fps, worstDelay } = tv.watch(3);
  assert.ok(fps > 29, `${fps} fps`);
  assert.ok(worstDelay <= 25);
});

test('better pictures are tried ever more rarely if they keep being too much', () => {
  const tv = television(1000 / 60, [40, 10]);
  tv.watch(120);
  const early = tv.changes.length;
  tv.watch(600);
  assert.equal(tv.pace.level, 1);
  assert.ok(early <= 9, `${early} changes in two minutes`);
  assert.ok(tv.changes.length - early <= 6, `${tv.changes.length - early} more in ten`);
});

test('the best picture comes back once the computer is less busy', () => {
  const tv = television(1000 / 60, [40, 30, 10]);
  tv.watch(8);
  assert.equal(tv.pace.level, 2);
  tv.costs.splice(0, 3, 10, 8, 5);
  tv.watch(30);
  assert.equal(tv.pace.level, 0);
});

test('a graphics driver that never reports back does not stop the picture', () => {
  let now = 0;
  const pace = new Pace({ mark: () => 1, isDone: () => false }, 3, () => {});
  let drawn = 0;
  for (; now < 10_000; now += 16) {
    if (!pace.ready(now)) continue;
    drawn++;
    pace.drawn(now);
  }
  assert.ok(drawn >= 15);
});
