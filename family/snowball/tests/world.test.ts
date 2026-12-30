import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA } from '../shared/config.ts';
import { COLLIDERS } from '../shared/world.ts';
import { NavGrid } from '../server/bots/nav.ts';

const nav = new NavGrid(COLLIDERS);
const open = [...nav.open.keys()].filter((i) => nav.open[i]);

test('no part of the village is sealed off', () => {
  // A player who spawned in a sealed pocket could never get out.
  assert.equal(nav.reachableFrom(open[0]!).size, open.length);
});

test('there is a healthy mix of open space and cover', () => {
  const share = open.length / ARENA.size ** 2;
  assert.ok(share > 0.45 && share < 0.75, `${Math.round(share * 100)}% open`);
});

test('paths avoid obstacles and end at the destination', () => {
  const from = { x: -22, z: -10 };
  const to = { x: 20, z: 6 };
  const path = nav.path(from, to);
  assert.ok(path.length > 0);
  let at = path[0]!;
  for (const next of path.slice(1)) {
    assert.ok(nav.canWalkStraight(at, next));
    at = next;
  }
  assert.ok(Math.hypot(at.x - to.x, at.z - to.z) < 2);
});
