import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { startLoop } from '../host/loop.ts';

test('keeps the pace, and broadcasts less often than it steps', async () => {
  let ticks = 0;
  let broadcasts = 0;
  const started = performance.now();
  const loop = startLoop({ tickRate: 30, snapshotRate: 20, tick: () => ticks++, broadcast: () => broadcasts++ });
  await sleep(1500);
  loop.stop();
  const seconds = (performance.now() - started) / 1000;
  assert.ok(Math.abs(ticks - 30 * seconds) <= 4, `${ticks} steps in ${seconds} s`);
  assert.ok(Math.abs(broadcasts - 20 * seconds) <= 4, `${broadcasts} broadcasts in ${seconds} s`);
  const after = ticks;
  await sleep(100);
  assert.equal(ticks, after, 'stopped');
});
