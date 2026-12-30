import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NET, PLAYER, SCORE, SNOWBALL } from '../shared/config.ts';
import { isFree } from '../shared/colliders.ts';
import { COLLIDERS } from '../shared/world.ts';
import { BotManager } from '../server/bots/bots.ts';
import { cleanName, uniqueName } from '../server/names.ts';
import { testGame, ticks } from './helpers.ts';

/** An unobstructed east-west lane along the north edge of the village. */
const LANE = -23.5;
const EAST = -Math.PI / 2;

describe('scoring', () => {
  test('hitting someone scores a point and records statistics', () => {
    const { game, throws, impacts, send, run, place } = testGame();
    const dave = place('Dave', 0, LANE, EAST);
    const emily = place('Emily', 10, LANE);
    send(dave, { fire: true });
    run(ticks(1));

    assert.equal(throws.length, 1);
    assert.equal(impacts.length, 1);
    const hit = impacts[0]!.hit!;
    assert.equal(hit.target, emily.id);
    assert.equal(hit.score, SCORE.hit);
    assert.ok(hit.distance > 8.5 && hit.distance <= 10);
    assert.equal(dave.score, 1);
    assert.equal(emily.score, 0);
    assert.equal(dave.stats.hits, 1);
    assert.equal(dave.stats.hitsOn.get(emily.id), 1);
    assert.equal(emily.stats.timesHit, 1);
    assert.equal(game.snowballs.size, 0);
  });

  test('missing costs nothing but ends a streak', () => {
    const { impacts, send, run, place } = testGame();
    const dave = place('Dave', 0, LANE, EAST);
    dave.score = 5;
    dave.stats.streak = 3;
    send(dave, { fire: true });
    run(ticks(3));
    assert.equal(impacts.length, 1);
    assert.equal(impacts[0]!.hit, undefined);
    assert.equal(dave.score, 5);
    assert.equal(dave.stats.streak, 0);
  });

  test('scenery protects whoever is behind it', () => {
    const { send, run, place, impacts } = testGame();
    // Either side of the big tree.
    const dave = place('Dave', 0, 4.5, 0);
    const emily = place('Emily', 0, -4.5);
    send(dave, { fire: true });
    run(ticks(1));
    assert.equal(impacts.length, 1);
    assert.equal(emily.stats.timesHit, 0);
  });

  test('new arrivals cannot be hit straight away', () => {
    const { game, send, run, place } = testGame();
    const dave = place('Dave', 0, LANE, EAST);
    const emily = place('Emily', 5, LANE);
    emily.protectedUntil = game.time + PLAYER.spawnProtectionMs;
    send(dave, { fire: true });
    run(ticks(1));
    assert.equal(emily.stats.timesHit, 0);
  });

  test('throws are judged against what the thrower could see', () => {
    const shoot = (lagMs: number) => {
      const { game, send, run, place } = testGame();
      const dave = place('Dave', 0, LANE, EAST);
      const emily = place('Emily', 5, LANE);
      run(ticks(1));
      // Emily has just stepped aside; a laggy phone still shows her in place.
      emily.body.z += 1.5;
      send(dave, { fire: true, viewTime: game.time - lagMs });
      run(ticks(0.3));
      return emily.stats.timesHit;
    };
    assert.equal(shoot(0), 0);
    assert.equal(shoot(300), 1);
  });

  test('a new game clears scores and statistics', () => {
    const { game, send, run, place } = testGame();
    const dave = place('Dave', 0, LANE, EAST);
    place('Emily', 5, LANE);
    send(dave, { fire: true });
    run(ticks(1));
    game.newGame();
    assert.equal(dave.score, 0);
    assert.equal(dave.stats.hits, 0);
  });
});

describe('fairness', () => {
  test('sending inputs too fast does not make a player faster', () => {
    const { send, run, place } = testGame();
    const cheat = place('Cheat', -20, LANE, EAST);
    const seconds = 3;
    for (let i = 0; i < ticks(seconds); i++) {
      for (let n = 0; n < 5; n++) send(cheat, { moveZ: 1 });
      run(1);
    }
    const limit = PLAYER.maxSpeed * (seconds * 1.1 + NET.inputBurst / NET.tickRate) + 0.1;
    assert.ok(cheat.body.x + 20 < limit, `travelled ${cheat.body.x + 20} m, limit ${limit} m`);
  });

  test('holding fire is limited by the cooldown', () => {
    const { throws, send, run, place } = testGame();
    const p = place('Dave', 0, LANE, EAST);
    for (let i = 0; i < ticks(SNOWBALL.cooldown * 4); i++) {
      send(p, { fire: true });
      run(1);
    }
    assert.equal(throws.length, 4);
  });

  test('old and repeated inputs are ignored', () => {
    const { game, run, place } = testGame();
    const p = place('Dave', 0, LANE, EAST);
    const message = { seq: 5, moveX: 0, moveZ: 1, yaw: EAST, pitch: 0, fire: false, viewTime: 0 };
    game.queueInput(p, message);
    game.queueInput(p, message);
    game.queueInput(p, { ...message, seq: 4 });
    assert.equal(p.queue.length, 1);
    run(1);
    assert.equal(p.lastSeq, 5);
  });

  test('players are pushed apart when too close', () => {
    const { run, place } = testGame();
    const a = place('A', 0, LANE);
    const b = place('B', 0.1, LANE);
    run(ticks(1));
    const gap = Math.hypot(a.body.x - b.body.x, a.body.z - b.body.z);
    assert.ok(gap > PLAYER.personalSpace * 0.95, `gap is ${gap}`);
  });
});

describe('joining', () => {
  test('spawns are clear of obstacles and other players', () => {
    const { game } = testGame();
    for (let i = 0; i < PLAYER.maxPlayers; i++) {
      const { body } = game.addPlayer(`P${i}`);
      assert.ok(isFree(body.x, body.z, PLAYER.radius, COLLIDERS));
      const others = game.activePlayers.filter((p) => p.body !== body);
      for (const o of others) {
        assert.ok(Math.hypot(o.body.x - body.x, o.body.z - body.z) > 2);
      }
    }
  });

  test('leaving hides a player but keeps their score', () => {
    const { game, left, place } = testGame();
    const dave = place('Dave', 0, LANE);
    dave.score = 7;
    game.exit(dave);
    assert.deepEqual(left, [dave.id]);
    assert.equal(game.snapshot().players.length, 0);
    game.enter(dave);
    assert.equal(game.roster()[0]!.score, 7);
  });

  test('names are tidied, shortened and made unique', () => {
    assert.equal(cleanName('  Aunt \n  Sue '), 'Aunt Sue');
    assert.equal(cleanName('\u202e\u200b '), null);
    assert.equal(cleanName(42), null);
    assert.equal(cleanName('x'.repeat(100))!.length, PLAYER.nameMaxLength);
    // An emoji counts as one character and is never cut in half.
    assert.equal(cleanName('👨‍👩‍👧'.repeat(20)), '👨‍👩‍👧'.repeat(PLAYER.nameMaxLength));
    assert.equal(uniqueName('Dave', ['dave', 'Dave 2']), 'Dave 3');
  });
});

test('bots explore, fight and score without getting stuck', () => {
  const { game, throws } = testGame();
  let seed = 7;
  const bots = new BotManager(game, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6; i++) bots.add();
  const visited = game.activePlayers.map(() => new Set<string>());
  for (let i = 0; i < ticks(90); i++) {
    bots.update();
    game.tick();
    game.activePlayers.forEach((p, n) => {
      visited[n]!.add(`${Math.round(p.body.x / 4)},${Math.round(p.body.z / 4)}`);
    });
  }
  const hits = game.activePlayers.reduce((sum, p) => sum + p.stats.hits, 0);
  const accuracy = hits / throws.length;
  assert.ok(throws.length > 40, `only ${throws.length} throws`);
  assert.ok(accuracy > 0.1 && accuracy < 0.75, `accuracy ${accuracy}`);
  for (const v of visited) assert.ok(v.size >= 8, `a bot only visited ${v.size} areas`);
  console.log(`  90 s with 6 bots: ${throws.length} throws, ${hits} hits (${Math.round(accuracy * 100)}%)`);

  assert.equal(bots.remove(), true);
  assert.equal(game.activePlayers.length, 5);
});
