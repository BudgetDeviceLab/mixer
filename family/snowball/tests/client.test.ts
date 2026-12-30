/** The parts of the client that hide network delay, run against the real game. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NET } from '../shared/config.ts';
import type { PlayerState, Snapshot } from '../shared/protocol.ts';
import type { PlayerInput } from '../shared/simulation.ts';
import { COLLIDERS } from '../shared/world.ts';
import { Timeline, type Pose } from '../client/src/net/timeline.ts';
import { Prediction } from '../client/src/player/prediction.ts';
import { input, testGame } from './helpers.ts';

const pose = (): Pose => ({ x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, isProtected: false });

describe('prediction', () => {
  /** Plays for a while with messages taking `delay` ticks each way. */
  function play(delay: number, seconds: number, meddle?: (tick: number, x: { x: number }) => void) {
    const { game, place } = testGame();
    const player = place('Dave', -12, -23.5, -Math.PI / 2);
    const local = new Prediction({ x: -12, z: -23.5, yaw: -Math.PI / 2 }, COLLIDERS);
    const toServer: { at: number; input: PlayerInput }[] = [];
    const toClient: { at: number; state: PlayerState }[] = [];
    let biggestJump = 0;
    let threw = 0;
    const last = { x: -12, z: -23.5 };
    const shown = { x: 0, z: 0 };
    for (let tick = 1; tick <= seconds * NET.tickRate; tick++) {
      const next = input({
        seq: tick, moveZ: Math.sin(tick / 20), moveX: Math.cos(tick / 31),
        yaw: -Math.PI / 2 + Math.sin(tick / 40), fire: tick % 5 === 0,
      });
      if (local.apply(next)) threw++;
      toServer.push({ at: tick + delay, input: next });
      while (toServer[0] && toServer[0].at <= tick) game.queueInput(player, toServer.shift()!.input);
      meddle?.(tick, player.body);
      game.tick();
      toClient.push({ at: tick + delay, state: game.snapshot().players[0]! });
      while (toClient[0] && toClient[0].at <= tick) local.reconcile(toClient.shift()!.state);
      local.position(1, 1 / 30, shown);
      biggestJump = Math.max(biggestJump, Math.hypot(shown.x - last.x, shown.z - last.z));
      Object.assign(last, shown);
    }
    return { player, local, biggestJump, threw };
  }

  test('matches the server exactly, so moving never feels laggy', () => {
    const { player, biggestJump, threw } = play(4, 20);
    assert.ok(biggestJump < 0.18, `jumped ${biggestJump} m in one step`);
    assert.ok(Math.abs(player.stats.thrown - threw) <= 1, 'both agree on the throws');
    assert.ok(threw > 20);
  });

  test('blends in corrections instead of jumping', () => {
    const shove = (tick: number, body: { x: number }) => {
      if (tick === 90) body.x += 1;
    };
    const { biggestJump } = play(3, 6, shove);
    assert.ok(biggestJump < 0.6, `jumped ${biggestJump} m in one step`);
  });
});

test('the phone and the server stay in step through a win and a new game', () => {
  const DELAY = 4;
  const { game, place } = testGame({ playAgainAfterMs: 0 });
  const player = place('Dave', -12, -23.5, -Math.PI / 2);
  const local = new Prediction({ x: -12, z: -23.5, yaw: -Math.PI / 2 }, COLLIDERS);
  const toServer: { at: number; input: PlayerInput }[] = [];
  const toClient: { at: number; run: () => void }[] = [];
  let frozen = false;
  let seq = 0;
  let threw = 0;
  let thrownBefore = 0;
  for (let tick = 1; tick <= 900; tick++) {
    if (!frozen) {
      const next = input({ seq: ++seq, moveZ: Math.sin(tick / 20), yaw: -Math.PI / 2, fire: true });
      // Judge only the new game: throws in the air when it ends are lost.
      if (local.apply(next) && tick > 330) threw++;
      toServer.push({ at: tick + DELAY, input: next });
    }
    while (toServer[0] && toServer[0].at <= tick) game.queueInput(player, toServer.shift()!.input);
    if (tick === 200) {
      game['win'](player);
      toClient.push({ at: tick + DELAY, run: () => (frozen = true) });
    }
    if (tick === 330) {
      game.playAgain();
      thrownBefore = player.stats.thrown;
      toClient.push({ at: tick + DELAY, run: () => {
        frozen = false;
        local.rest();
      } });
    }
    game.tick();
    const state = game.snapshot().players[0]!;
    toClient.push({ at: tick + DELAY, run: () => local.reconcile(state) });
    while (toClient[0] && toClient[0].at <= tick) toClient.shift()!.run();
    if (tick === 329) {
      assert.ok(frozen);
      assert.ok(Math.hypot(local.body.x - player.body.x, local.body.z - player.body.z) < 0.01, 'stopped in the same place');
    }
  }
  assert.equal(thrownBefore, 0, 'statistics start again');
  assert.ok(threw > 20);
  assert.ok(Math.abs(player.stats.thrown - threw) <= 1, `threw ${threw}, server saw ${player.stats.thrown}`);
});

describe('timeline', () => {
  const state = (x: number, vx = 0): PlayerState => [1, x, 0, vx, 0, 0, 0, 0, 0];
  const snap = (t: number, x: number, vx = 0): Snapshot => ({ t, players: [state(x, vx)] });

  test('blends between snapshots', () => {
    const line = new Timeline();
    line.push(snap(1000, 0), 0);
    line.push(snap(1050, 1), 50);
    assert.equal(line.pose(1, 1025, pose())!.x, 0.5);
    assert.equal(line.pose(99, 1025, pose()), null);
  });

  test('keeps moving briefly when snapshots are late, then stops', () => {
    const line = new Timeline();
    line.push(snap(1000, 0, 4), 0);
    assert.ok(Math.abs(line.pose(1, 1050, pose())!.x - 0.2) < 1e-9);
    assert.equal(line.pose(1, 5000, pose())!.x, (4 * NET.maxExtrapolationMs) / 1000);
  });

  test('does not slide players across the map when they respawn', () => {
    const line = new Timeline();
    line.push(snap(1000, -20), 0);
    line.push(snap(1050, 20), 50);
    assert.equal(line.pose(1, 1025, pose())!.x, 20);
  });

  test('is not thrown off by one slow message', () => {
    const line = new Timeline();
    line.push(snap(1000, 0), 0);
    const before = line.renderTime(100);
    line.push(snap(1050, 0), 450); // 400 ms late
    assert.ok(Math.abs(line.renderTime(100) - before) < 10);
  });

  test('events wait until the picture catches up with them', () => {
    const line = new Timeline();
    const seen: number[] = [];
    line.schedule(1000, () => seen.push(1));
    line.schedule(1100, () => seen.push(2));
    line.runDueEvents(1050);
    assert.deepEqual(seen, [1]);
  });
});
