/** The Advanced Rules, and choosing between sets of rules. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import { Prediction } from '../client/src/player/prediction.ts';
import { createApp } from '../server/app.ts';
import { BotManager } from '../server/bots/bots.ts';
import type { Player } from '../server/game.ts';
import { PLAYER, ROUND } from '../shared/config.ts';
import { seededRandom } from '../shared/math.ts';
import type {
  ClientToServer, HostInfo, JoinResponse, Profile, RuleChoice, ServerToClient,
} from '../shared/protocol.ts';
import { parseRuleSetId, ruleSets, type RuleSetId } from '../shared/rules.ts';
import { COLLIDERS } from '../shared/world.ts';
import { input, testGame, ticks } from './helpers.ts';

const LANE = -23.5; // A long, empty stretch along the north edge.
const EAST = -Math.PI / 2;

/** Ann, Ben and Cat, far enough apart to choose who hits whom. */
function advanced(points = 100) {
  const t = testGame({ startingPoints: points });
  t.game.newGame('advanced');
  const ann = t.place('Ann', 0, LANE, EAST);
  const ben = t.place('Ben', 5, LANE, EAST);
  const cat = t.place('Cat', 12, LANE, -EAST);
  /** Moves the target in front of the thrower and hits them. */
  const hit = (from: Player, to: Player) => {
    Object.assign(from.body, { x: 0, z: LANE, yaw: EAST, pitch: 0, cooldown: 0 });
    Object.assign(to.body, { x: 5, z: LANE });
    for (const h of to.history) Object.assign(h, { x: 5, z: LANE });
    for (const p of t.game.fighters) if (p !== from && p !== to) Object.assign(p.body, { x: -15, z: LANE });
    to.protectedUntil = 0;
    const { timesHit } = to.stats;
    t.send(from, { yaw: EAST, pitch: 0, fire: true });
    t.run(ticks(0.5));
    assert.equal(to.stats.timesHit, timesHit + 1, `${from.name} hit ${to.name}`);
  };
  return { ...t, ann, ben, cat, hit };
}

describe('the default rules', () => {
  test('are what a game starts with, and cost nothing when hit', () => {
    const { game, impacts, send, run, place } = testGame();
    assert.equal(game.rules.name, 'Default Rules');
    const dave = place('Dave', 0, LANE, EAST);
    const emily = place('Emily', 5, LANE);
    send(dave, { fire: true });
    run(ticks(1));
    assert.deepEqual([dave.score, emily.score], [1, 0]);
    assert.equal(emily.outAt, null);
    assert.equal(impacts[0]!.hit!.out, false);
  });
});

describe('the advanced rules', () => {
  test('everyone starts with 100 points and loses one when hit', () => {
    assert.equal(ROUND.startingPoints, 100);
    const { ann, ben, cat, hit, impacts } = advanced();
    assert.deepEqual([ann.score, ben.score, cat.score], [100, 100, 100]);
    hit(ann, ben);
    assert.deepEqual([ann.score, ben.score, cat.score], [100, 99, 100]);
    const { score, targetScore, out } = impacts.at(-1)!.hit!;
    assert.deepEqual({ score, targetScore, out }, { score: 100, targetScore: 99, out: false });
  });

  test('reaching zero knocks you out, but the others fight on', () => {
    const { game, ann, ben, cat, hit, impacts, throws, send, run } = advanced(2);
    hit(ann, ben);
    assert.equal(ben.outAt, null);
    hit(ann, ben);
    assert.equal(impacts.at(-1)!.hit!.out, true);
    assert.equal(ben.score, 0);
    assert.equal(game.victory, null);

    assert.deepEqual(game.fighters, [ann, cat]);
    assert.ok(!game.snapshot().players.some((p) => p[0] === ben.id), 'nobody can see them');
    assert.equal(game.roster().find((p) => p.name === 'Ben')!.out, true, 'but they are still listed');

    // Nothing they do matters, and snowballs fly straight through.
    const { x, z } = ben.body;
    const thrown = throws.length;
    for (let i = 0; i < 30; i++) {
      send(ben, { moveZ: 1, fire: true });
      run(1);
    }
    assert.deepEqual([ben.body.x, ben.body.z, throws.length], [x, z, thrown]);
    const { timesHit } = ben.stats;
    send(ann, { yaw: EAST, fire: true });
    run(ticks(1));
    assert.equal(ben.stats.timesHit, timesHit);

    // Nor does any of it catch up with them in the next game.
    const before = throws.length;
    game.newGame();
    run(ticks(1));
    assert.deepEqual([ben.body.x, ben.body.z, throws.length], [x, z, before]);
  });

  test('nobody can be knocked out twice', () => {
    const { ann, ben, cat, hit, send, run, impacts } = advanced(2);
    hit(ann, ben);
    // Two snowballs that arrive in the same instant.
    for (const [p, from, yaw] of [[ann, 0, EAST], [cat, 10, -EAST]] as const) {
      Object.assign(p.body, { x: from, z: LANE, yaw, cooldown: 0 });
      for (const h of p.history) Object.assign(h, { x: from, z: LANE });
      send(p, { yaw, fire: true });
    }
    run(ticks(0.5));
    assert.equal(impacts.filter((e) => e.hit?.out).length, 1);
    assert.equal(ben.stats.timesHit, 2);
  });

  test('the last one standing wins, and places go to whoever lasted longest', () => {
    const { game, ann, ben, cat, hit, victories } = advanced(2);
    for (let i = 0; i < 2; i++) hit(cat, ann);
    assert.equal(victories.length, 0);
    hit(ben, cat);
    for (let i = 0; i < 2; i++) hit(cat, ben);
    assert.equal(victories.length, 1);
    assert.deepEqual(
      victories[0]!.standings.map((p) => [p.name, p.score, p.place]), [['Cat', 1, 1], ['Ben', 0, 2], ['Ann', 0, 3]],
    );
    assert.equal(victories[0]!.playAgainInMs, 20_000);
    assert.ok(game.victory);
  });

  test('two last snowballs in the air still leave one winner', () => {
    const { game, ann, ben, cat, hit, send, run, victories } = advanced(1);
    hit(ann, cat);
    Object.assign(ann.body, { x: 0, z: LANE, yaw: EAST, cooldown: 0 });
    Object.assign(ben.body, { x: 5, z: LANE, yaw: -EAST, cooldown: 0 });
    for (const h of ben.history) Object.assign(h, { x: 5, z: LANE });
    for (const h of ann.history) Object.assign(h, { x: 0, z: LANE });
    send(ann, { yaw: EAST, fire: true });
    send(ben, { yaw: -EAST, fire: true });
    run(ticks(1));
    assert.equal(victories.length, 1);
    assert.equal(game.fighters.length, 1);
    assert.equal(victories[0]!.standings[0]!.score, 1);
  });

  test('a new game brings everyone back, by either set of rules', () => {
    const { game, ann, ben, hit } = advanced(1);
    hit(ann, ben);
    game.newGame();
    assert.equal(ben.outAt, null);
    assert.equal(ben.score, 1);
    assert.ok(ben.protectedUntil >= game.time + PLAYER.spawnProtectionMs, 'with a moment to get ready');
    assert.equal(game.fighters.length, 3);
    game.newGame('default');
    assert.deepEqual(game.activePlayers.map((p) => p.score), [0, 0, 0]);
    assert.equal(game.rules.id, 'default');
  });

  test('leaving does not bring you back to life', () => {
    const { game, ann, ben, hit } = advanced(1);
    hit(ann, ben);
    game.exit(ben);
    game.enter(ben);
    assert.ok(ben.outAt !== null);
    assert.equal(game.fighters.length, 2);
  });

  test('arriving late means starting with full points', () => {
    const { game, ann, ben, hit } = advanced(3);
    hit(ann, ben);
    assert.equal(game.addPlayer('Late').score, 3);
  });

  describe('when somebody disappears', () => {
    test('the game waits a while for them to come back', () => {
      const { game, ann, ben, cat, hit, run, victories } = advanced(1);
      game.exit(cat);
      hit(ann, ben);
      run(ticks(ROUND.awaySeconds - 5));
      assert.equal(victories.length, 0, 'Cat might only be reading a message');
      game.enter(cat);
      run(ticks(ROUND.awaySeconds + 5));
      assert.equal(victories.length, 0, 'and did come back');
      game.exit(cat);
      run(ticks(ROUND.awaySeconds + 1));
      assert.equal(victories[0]!.standings[0]!.name, 'Ann');
    });

    test('nobody wins by default before anyone has been knocked out', () => {
      const { game, ben, cat, run, victories } = advanced();
      game.exit(ben);
      game.exit(cat);
      run(ticks(120));
      assert.equal(victories.length, 0);
    });

    test('the Wi-Fi going down for everyone does not count', () => {
      const { game, ann, ben, cat, hit, run, victories } = advanced(1);
      const dan = game.addPlayer('Dan');
      hit(ann, ben);
      for (const p of [ann, ben, cat, dan]) game.exit(p);
      run(ticks(300));
      game.enter(ann);
      run(ticks(5));
      assert.equal(victories.length, 0, 'the first one back has not won');
      game.enter(cat);
      run(ticks(60));
      assert.equal(victories.length, 0);
    });
  });

  describe('with bots', () => {
    test('people who are out do not have to watch bots fight it out', () => {
      const { game, ann, ben, cat, hit, victories } = advanced(3);
      for (const p of [ben, cat]) p.isBot = true;
      hit(ann, ben);
      for (let i = 0; i < 2; i++) hit(ben, ann);
      assert.equal(victories.length, 0);
      hit(ben, ann);
      assert.equal(victories[0]!.standings[0]!.name, 'Cat', 'the one with the most points left');
      assert.deepEqual(game.victory!.standings.map((p) => p.place), [1, 2, 3]);
    });

    test('they can finish a game by themselves', () => {
      const { game, victories } = testGame({ startingPoints: 5 });
      game.newGame('advanced');
      const bots = new BotManager(game, seededRandom(3));
      for (let i = 0; i < 5; i++) bots.add();
      while (victories.length === 0 && game.time < 15 * 60_000) {
        bots.update();
        game.tick();
      }
      const standings = victories[0]!.standings;
      assert.deepEqual(standings.map((p) => p.out), [false, true, true, true, true]);
      assert.deepEqual(standings.map((p) => p.place), [1, 2, 3, 4, 5]);
    });
  });

  test('the phone and the server agree again after being out', () => {
    const { game, ann, ben, hit, run } = advanced(1);
    const start = { x: ben.body.x, z: ben.body.z, yaw: EAST };
    const local = new Prediction(start, COLLIDERS);
    let seq = 100;
    const step = (over = {}) => {
      const next = input({ seq: ++seq, yaw: EAST, viewTime: game.time, ...over });
      local.apply(next);
      game.queueInput(ben, next);
      run(1);
      const state = game.snapshot().players.find((p) => p[0] === ben.id);
      if (state) local.reconcile(state);
    };
    for (let i = 0; i < 20; i++) step({ moveZ: 1, fire: true });
    hit(ann, ben);
    // The phone goes on for a moment before it hears the news.
    for (let i = 0; i < 5; i++) step({ moveZ: 1, fire: true });
    run(ticks(3));
    game.newGame();
    local.rest();
    const { thrown } = ben.stats;
    let threw = 0;
    for (let i = 0; i < 90; i++) {
      const next = input({ seq: ++seq, yaw: EAST, moveX: Math.sin(i / 9), fire: true, viewTime: game.time });
      if (local.apply(next)) threw++;
      game.queueInput(ben, next);
      run(1);
      local.reconcile(game.snapshot().players.find((p) => p[0] === ben.id)!);
    }
    assert.ok(Math.hypot(local.body.x - ben.body.x, local.body.z - ben.body.z) < 0.02);
    assert.equal(ben.stats.thrown - thrown, threw);
  });
});

test('the descriptions mention the points actually in use', () => {
  const { default: normal, advanced: harder } = ruleSets({ pointsToWin: 7, startingPoints: 9 });
  assert.match(normal.summary, /\b7\b/);
  assert.match(normal.goal, /\b7\b/);
  assert.match(harder.summary, /\b9 points\b/);
  assert.deepEqual(['default', 'advanced', 'toString', '', null, 3, {}].map(parseRuleSetId),
    ['default', 'advanced', undefined, undefined, undefined, undefined, undefined]);
});

describe('choosing the rules', () => {
  type Client = Socket<ServerToClient, ClientToServer> & { choice?: RuleChoice };
  let app: Awaited<ReturnType<typeof createApp>>;
  let url: string;
  const clients: Client[] = [];
  const connect = async () => {
    const c: Client = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    clients.push(c);
    c.on('rules', (choice) => (c.choice = choice));
    await new Promise<void>((resolve) => c.once('rules', () => resolve()));
    return c;
  };
  const session = (name: string) => `session-${name}`.padEnd(20, '-');
  const join = (c: Client, name: string) => new Promise<JoinResponse & { ok: true }>((resolve) =>
    c.emit('join', { name, sessionId: session(name) }, (r) => resolve(r as never)));
  const told = (c: Client) => [c.choice!.current, c.choice!.settled];

  before(async () => {
    app = await createApp({ pages: 'none', round: { playAgainAfterMs: 0 } });
    await new Promise<void>((resolve) => app.http.listen(0, resolve));
    url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  });
  beforeEach(async () => {
    for (const c of clients.splice(0)) c.disconnect();
    await sleep(60);
    app.game.newGame('default');
  });
  after(async () => {
    for (const c of clients) c.disconnect();
    await app.close();
  });

  test('is up to the first one in, and everyone else hears about it', async () => {
    const [ann, ben, tv] = await Promise.all([connect(), connect(), connect()]);
    await new Promise<HostInfo>((resolve) => tv.emit('watch', resolve));
    assert.deepEqual(ann.choice!.choices.map((r) => r.name), ['Default Rules', 'Advanced Rules']);
    assert.deepEqual(told(ben), ['default', false]);

    const onTv = new Promise<string>((resolve) => tv.once('newGame', (rules) => resolve(rules.name)));
    ann.emit('chooseRules', 'advanced');
    assert.equal(await onTv, 'Advanced Rules');
    await sleep(40);
    assert.deepEqual(told(ben), ['advanced', true], 'even before Ann has finished her training');

    // Ben was just as quick to choose, but not quite.
    ben.emit('chooseRules', 'default');
    const joined = await join(ben, 'Ben');
    assert.equal(joined.rules.id, 'advanced');
    assert.equal(joined.roster[0]!.score, 100);
  });

  test('is possible again once everyone has gone', async () => {
    const [ann, ben] = await Promise.all([connect(), connect()]);
    await join(ann, 'Ann');
    await sleep(40);
    assert.deepEqual(told(ben), ['default', true]);
    ann.disconnect();
    await sleep(60);
    assert.deepEqual(told(ben), ['default', false]);
  });

  test('is not asked of someone coming back to their own game', async () => {
    const ann = await connect();
    await join(ann, 'Ann');
    const player = app.game.activePlayers[0]!;
    player.score = 30;
    ann.emit('leave');
    await sleep(40);
    assert.deepEqual(told(ann), ['default', true], 'having left by the menu');
    ann.disconnect();

    const [reloaded, stranger] = await Promise.all([connect(), connect()]);
    await new Promise<Profile | null>((resolve) => reloaded.emit('recall', session('Ann'), resolve));
    assert.deepEqual(told(reloaded), ['default', true], 'or having reloaded the page');
    assert.deepEqual(told(stranger), ['default', false]);

    stranger.emit('chooseRules', 'default');
    await sleep(40);
    assert.equal(player.score, 30, 'choosing the same rules leaves scores alone');
  });

  test('comes round again after every win', async () => {
    const [ann, ben] = await Promise.all([connect(), connect()]);
    await join(ann, 'Ann');
    await join(ben, 'Ben');
    const next = (c: Client) => new Promise<RuleSetId>((resolve) => c.once('newGame', (rules) => resolve(rules.id)));
    for (const rules of ['advanced', 'default'] as const) {
      app.game['win'](app.game.activePlayers[0]!);
      const heard = Promise.all([next(ann), next(ben)]);
      ben.emit('playAgain', rules);
      assert.deepEqual(await heard, [rules, rules]);
    }
    app.game['win'](app.game.activePlayers[0]!);
    const heard = next(ann);
    ben.emit('playAgain', 'nonsense' as never);
    assert.equal(await heard, 'default', 'anything odd means the same again');
  });

  test('is open to the host at any time, but not to phones', async () => {
    const [ann, tv] = await Promise.all([connect(), connect()]);
    await join(ann, 'Ann');
    ann.emit('startOver', 'advanced');
    ann.emit('chooseRules', 'nonsense' as never);
    await sleep(60);
    assert.equal(app.game.rules.id, 'default');
    await new Promise<HostInfo>((resolve) => tv.emit('watch', resolve));
    tv.emit('startOver', 'advanced');
    await sleep(60);
    assert.equal(app.game.rules.id, 'advanced');
    assert.equal(app.game.activePlayers[0]!.score, 100);
  });
});
