/** Winning, celebrating and starting again. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import { ordinal } from '../client/src/game/standings.ts';
import { createApp } from '../server/app.ts';
import type { Player } from '../server/game.ts';
import { PLAYER, ROUND } from '../shared/config.ts';
import type {
  ClientToServer, HostInfo, JoinResponse, ServerToClient, Victory,
} from '../shared/protocol.ts';
import { testGame, ticks } from './helpers.ts';

const LANE = -23.5; // A long, empty stretch along the north edge.
const EAST = -Math.PI / 2;

describe('winning', () => {
  /** Dave needs one more hit, and Emily is right in front of him. */
  function nearlyWon() {
    const t = testGame();
    const dave = t.place('Dave', 0, LANE, EAST);
    const emily = t.place('Emily', 5, LANE);
    dave.score = ROUND.pointsToWin - 1;
    emily.score = 40;
    return { ...t, dave, emily };
  }

  test('takes 100 points, and 20 seconds before playing again', () => {
    assert.equal(ROUND.pointsToWin, 100);
    assert.equal(ROUND.playAgainAfterMs, 20_000);
  });

  test('the first to the target wins, and everyone hears the final scores', () => {
    const { game, send, run, dave, victories } = nearlyWon();
    run(30);
    assert.equal(game.victory, null, '99 is not enough');
    send(dave, { fire: true });
    run(ticks(1));
    assert.equal(victories.length, 1);
    assert.deepEqual(victories[0]!.standings.map((p) => [p.name, p.score]), [['Dave', 100], ['Emily', 40]]);
    assert.equal(victories[0]!.playAgainInMs, 20_000);
  });

  test('play stops: no moving, throwing or scoring', () => {
    const { game, send, run, dave, emily, throws } = nearlyWon();
    send(emily, { yaw: -EAST, fire: true });
    send(dave, { fire: true });
    run(ticks(1));
    const thrown = throws.length;
    const { x, z } = emily.body;
    for (let i = 0; i < 60; i++) {
      send(emily, { moveZ: 1, fire: true });
      send(dave, { fire: true });
      run(1);
    }
    assert.deepEqual([emily.body.x, emily.body.z], [x, z]);
    assert.equal(throws.length, thrown);
    assert.deepEqual([dave.score, emily.score], [100, 40]);
    assert.equal(game.snowballs.size, 0);
  });

  test('a new game can only start once the wait is over', () => {
    const { game, send, run, dave, emily } = nearlyWon();
    game.playAgain();
    assert.equal(dave.score, 99, 'not while a game is going on');
    send(dave, { fire: true });
    run(ticks(1));
    run(ticks(18));
    game.playAgain();
    assert.ok(game.victory, 'still being celebrated');
    run(ticks(2));
    game.playAgain();
    assert.equal(game.victory, null);
    assert.deepEqual([dave.score, emily.score], [0, 0]);
    assert.ok(emily.protectedUntil >= game.time + PLAYER.spawnProtectionMs, 'a moment to get ready');

    emily.protectedUntil = 0;
    send(dave, { fire: true });
    run(ticks(1));
    assert.equal(dave.score, 1, 'and the fight is on again');
  });

  test('the host can cut a celebration short', () => {
    const { game, send, run, dave } = nearlyWon();
    send(dave, { fire: true });
    run(ticks(1));
    game.newGame();
    assert.equal(game.victory, null);
    assert.equal(dave.score, 0);
  });

  test('a winner who leaves is still the winner', () => {
    const { game, send, run, dave } = nearlyWon();
    send(dave, { fire: true });
    run(ticks(1));
    game.exit(dave);
    assert.equal(game.victory!.standings[0]!.name, 'Dave');
  });
});

test('places are shared by equal scores', () => {
  const { game, place } = testGame();
  const [ann, ...others] = ['Ann', 'Ben', 'Cat', 'Dan'].map((name, i) => place(name, i * 3 - 6, LANE));
  ann!.score = 100;
  others.forEach((p, i) => (p.score = [60, 12, 60][i]!));
  game['win'](ann!);
  assert.deepEqual(game.victory!.standings.map((p) => [p.name, p.place]), [['Ann', 1], ['Ben', 2], ['Dan', 2], ['Cat', 4]]);
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
});

describe('winning over the network', () => {
  type Client = Socket<ServerToClient, ClientToServer>;
  let app: Awaited<ReturnType<typeof createApp>>;
  let url: string;
  const clients: Client[] = [];
  const connect = async () => {
    const c: Client = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    clients.push(c);
    await new Promise<void>((resolve) => c.once('connect', resolve));
    return c;
  };
  const join = (c: Client, name: string) =>
    new Promise<JoinResponse & { ok: true }>((resolve) =>
      c.emit('join', { name, sessionId: `session-${name}`.padEnd(20, '-') }, (r) => resolve(r as never)));

  before(async () => {
    app = await createApp({ pages: 'none', round: { pointsToWin: 5, playAgainAfterMs: 400 } });
    await new Promise<void>((resolve) => app.http.listen(0, resolve));
    url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  });
  after(async () => {
    for (const c of clients) c.disconnect();
    await app.close();
  });

  test('everyone sees the winner, and any player can start again', async () => {
    const [ann, ben, tv] = await Promise.all([connect(), connect(), connect()]);
    const joined = await join(ann, 'Ann');
    await join(ben, 'Ben');
    assert.equal(joined.rules.pointsToWin, 5);
    assert.equal(joined.rules.name, 'Default Rules');
    assert.equal(joined.victory, null);
    await new Promise<HostInfo>((resolve) => tv.emit('watch', resolve));

    const heard = [ann, ben, tv].map((c) => new Promise<Victory>((resolve) => c.once('victory', resolve)));
    const [a, b] = app.game.activePlayers as [Player, Player];
    a.score = 4;
    Object.assign(a.body, { x: 0, z: LANE, yaw: EAST });
    Object.assign(b.body, { x: 5, z: LANE });
    for (const h of b.history) Object.assign(h, { x: 5, z: LANE });
    b.protectedUntil = 0;
    ann.emit('input', [1, 0, 0, EAST, 0, 1, app.game.time]);
    for (const v of await Promise.all(heard)) assert.equal(v.standings[0]!.name, 'Ann');

    // Arriving in the middle of it.
    const late = await join(await connect(), 'Late');
    assert.equal(late.victory!.standings[0]!.name, 'Ann');
    // Rounded, as arithmetic with fractions of a tick can end up a hair over.
    assert.ok(Math.round(late.victory!.playAgainInMs) <= 400);

    ben.emit('playAgain', 'default');
    await sleep(60);
    assert.ok(app.game.victory, 'too soon');
    await sleep(450);
    tv.emit('playAgain', 'default');
    await sleep(60);
    assert.ok(app.game.victory, 'only players may ask');
    const reset = new Promise<void>((resolve) => ann.once('newGame', () => resolve()));
    ben.emit('playAgain', 'default');
    await reset;
    assert.equal(app.game.victory, null);
    assert.deepEqual(app.game.activePlayers.map((p) => p.score), [0, 0, 0]);
  });
});
