/** Runs the real server and talks to it over real sockets. */
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import { PHOTO, photoPath, type Look } from '../shared/look.ts';
import type {
  ClientToServer, HostInfo, JoinRequest, JoinResponse, PlayerInfo, Profile, ServerToClient, Snapshot,
} from '../shared/protocol.ts';
import { PLAYER_COLORS } from '../shared/config.ts';
import { createApp } from '../server/app.ts';
import { jpegSize, parsePhotos } from '../server/photos.ts';
import { parseInput, parseJoin } from '../server/sockets.ts';
import { jpeg } from './helpers.ts';

type Client = Socket<ServerToClient, ClientToServer>;
const SESSION = 'session-aaaaaaaaaaaaaaaa';

let app: Awaited<ReturnType<typeof createApp>>;
let url: string;
const clients: Client[] = [];

const connect = async (): Promise<Client> => {
  const client: Client = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  clients.push(client);
  await new Promise<void>((resolve) => client.once('connect', resolve));
  return client;
};
const join = (c: Client, name: string, sessionId = SESSION, more: Partial<JoinRequest> = {}) =>
  new Promise<JoinResponse>((resolve) => c.emit('join', { name, sessionId, ...more }, resolve));
const recall = (c: Client, sessionId: string) =>
  new Promise<Profile | null>((resolve) => c.emit('recall', sessionId, resolve));
const watch = (c: Client) => new Promise<HostInfo>((resolve) => c.emit('watch', resolve));
const nextSnapshot = (c: Client) => new Promise<Snapshot>((resolve) => c.once('snapshot', resolve));

describe('over the network', () => {
  before(async () => {
    app = await createApp({ pages: 'none' });
    await new Promise<void>((resolve) => app.http.listen(0, resolve));
    url = `http://127.0.0.1:${(app.http.address() as AddressInfo).port}`;
  });
  beforeEach(async () => {
    for (const c of clients.splice(0)) c.disconnect();
    await sleep(50);
    while (app.bots.remove());
    for (const p of [...app.game.players.values()]) p.score = 0;
  });
  after(async () => {
    for (const c of clients) c.disconnect();
    await app.close();
  });

  test('a player joins, moves, and a spectator sees it', async () => {
    const tv = await connect();
    await watch(tv);
    const phone = await connect();
    const joined = await join(phone, 'Dave');
    assert.ok(joined.ok);
    assert.deepEqual(joined.roster.map((p) => p.name), ['Dave']);

    const start = (await nextSnapshot(tv)).players.find((p) => p[0] === joined.you)!;
    // Walk forwards, then sideways in case they started out facing a wall.
    for (let seq = 1; seq <= 40; seq++) {
      phone.emit('input', [seq, seq > 20 ? 1 : 0, seq <= 20 ? 1 : 0, joined.spawn.yaw, 0, 0, 0]);
      await sleep(33);
    }
    await sleep(100);
    const end = (await nextSnapshot(tv)).players.find((p) => p[0] === joined.you)!;
    assert.equal(end[7], 40, 'every input was processed');
    assert.ok(Math.hypot(end[1] - start[1], end[2] - start[2]) > 0.5, 'the player moved');
  });

  test('snapshots arrive at about 20 per second', async () => {
    const tv = await connect();
    await watch(tv);
    let count = 0;
    tv.on('snapshot', () => count++);
    await sleep(2000);
    assert.ok(count >= 34 && count <= 46, `${count} snapshots in two seconds`);
  });

  test('snapshots keep coming in the thick of a fight', async () => {
    // Regression: snapshots sent right after a throw or impact used to be lost.
    const tv = await connect();
    await watch(tv);
    const fighter = app.game.addPlayer('Fighter');
    let count = 0;
    let events = 0;
    tv.on('snapshot', () => count++);
    tv.on('throw', () => {
      events++;
    });
    let seq = 0;
    const timer = setInterval(() => {
      // Throw as fast as the ticks allow, ignoring the cooldown.
      fighter.body.cooldown = 0;
      app.game.queueInput(fighter, {
        seq: ++seq, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, fire: true, viewTime: app.game.time,
      });
    }, 1000 / 30);
    await sleep(2000);
    clearInterval(timer);
    app.game.remove(fighter);
    assert.ok(events > 30, `only ${events} throws`);
    assert.ok(count >= 34, `only ${count} snapshots in two seconds, during ${events} throws`);
  });

  test('reconnecting restores the same player and score', async () => {
    const first = await connect();
    const a = await join(first, 'Dave');
    assert.ok(a.ok);
    app.game.players.get(a.you)!.score = 12;
    first.disconnect();
    await sleep(100);
    assert.equal(app.game.activePlayers.length, 0, 'disappears while disconnected');

    const second = await connect();
    const b = await join(second, 'Dave');
    assert.ok(b.ok);
    assert.equal(b.you, a.you);
    assert.equal(b.roster[0]!.score, 12);
  });

  test('a second connection takes over from the first', async () => {
    const first = await connect();
    await join(first, 'Dave');
    const replaced = new Promise<void>((resolve) => first.once('replaced', resolve));
    const second = await connect();
    await join(second, 'Dave');
    await replaced;
    first.disconnect();
    await sleep(100);
    assert.equal(app.game.activePlayers.length, 1, 'the old connection closing changes nothing');
  });

  test('host commands need a host connection', async () => {
    const phone = await connect();
    await join(phone, 'Mischief');
    phone.emit('host', 'addBot');
    await sleep(80);
    assert.equal(app.bots.count, 0);

    const tv = await connect();
    const info = await watch(tv);
    assert.equal(info.canControl, true);
    assert.match(info.joinUrl, /^http:\/\/.+:\d+$/);
    assert.match(info.qrSvg, /<svg/);
    for (let i = 0; i < 3; i++) tv.emit('host', 'addBot');
    await sleep(80);
    assert.equal(app.bots.count, 3);
    phone.emit('host', 'removeAllBots');
    await sleep(80);
    assert.equal(app.bots.count, 3);
    tv.emit('host', 'removeAllBots');
    await sleep(80);
    assert.equal(app.bots.count, 0);
  });

  test('photos and costume reach everyone, and survive reconnecting', async () => {
    const session = 'session-photographed';
    const look: Look = { costume: 'elf', color: PLAYER_COLORS[2]! };
    const photos = { happy: jpeg(1), angry: jpeg(2), shocked: jpeg(3) } as unknown as JoinRequest['photos'];
    const tv = await connect();
    await watch(tv);
    const seen = new Promise<PlayerInfo>((resolve) => tv.once('player', resolve));
    const phone = await connect();
    assert.equal(await recall(phone, session), null, 'nobody knows them yet');
    assert.ok((await join(phone, 'Jo', session, { look, photos })).ok);

    const info = await seen;
    assert.equal(info.costume, 'elf');
    assert.equal(info.color, look.color);
    const id = info.photos!;
    const response = await fetch(url + photoPath(id, 'angry'));
    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), jpeg(2));

    // Coming back without mentioning photos keeps them, as does sending them again.
    phone.disconnect();
    const again = await connect();
    assert.deepEqual(await recall(again, session), { name: 'Jo', look, photos: id });
    for (const more of [{}, { photos }]) {
      const back = await join(again, 'Jo', session, more);
      assert.ok(back.ok);
      const mine = back.roster.find((p) => p.id === back.you)!;
      assert.equal(mine.photos, id);
      assert.equal(mine.costume, 'elf');
    }

    // Choosing a cartoon face really deletes them.
    await join(again, 'Jo', session, { photos: null });
    assert.equal((await fetch(url + photoPath(id, 'angry'))).status, 404);
    assert.equal(app.people.withPhotos, 0);
  });

  test('photos saved before playing are there in another window', async () => {
    const session = 'session-second-window';
    const photos = { happy: jpeg(4), angry: jpeg(5), shocked: jpeg(6) } as unknown as JoinRequest['photos'];
    const first = await connect();
    first.emit('save', { sessionId: session, name: 'Kim', look: { costume: 'santa', color: PLAYER_COLORS[1]! }, photos });
    await sleep(80);
    assert.equal(app.game.activePlayers.length, 0, 'saving is not joining');
    first.disconnect();

    const second = await connect();
    const profile = await recall(second, session);
    assert.equal(profile?.name, 'Kim');
    const joined = await join(second, 'Kim', session);
    assert.ok(joined.ok);
    const me = joined.roster.find((p) => p.id === joined.you)!;
    assert.equal(me.photos, profile!.photos);
    assert.equal(me.costume, 'santa');
    await join(second, 'Kim', session, { photos: null });
  });

  test("trouble on a phone reaches the terminal, but can't play tricks on it", async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const phone = await connect();
    await join(phone, 'Dave');
    for (let i = 0; i < 30; i++) phone.emit('trouble', `it broke\u001b[2J\n${'x'.repeat(5000)}`);
    await sleep(100);
    assert.equal(warn.mock.callCount(), 10, 'a phone in a loop is ignored after a while');
    const text = String(warn.mock.calls[0]!.arguments[0]);
    assert.match(text, /Dave.*it broke/);
    assert.ok(!text.includes('\u001b') && text.length < 700);
  });

  test('pictures that are not small photos are refused', async () => {
    const c = await connect();
    const photos = { happy: jpeg(1), angry: jpeg(1), shocked: Buffer.from('<svg onload=alert(1)>') };
    const response = await join(c, 'Jo', 'session-bad-photos', { photos: photos as never });
    assert.equal(response.ok, false);
    assert.equal(app.people.withPhotos, 0);
  });

  test('malformed messages are survived', async () => {
    const c = await connect();
    const raw = c as unknown as { emit(event: string, ...args: unknown[]): void };
    raw.emit('join');
    raw.emit('join', null, () => {});
    raw.emit('input', 'nonsense');
    raw.emit('input', [1, 2]);
    raw.emit('watch', 5);
    raw.emit('latency');
    raw.emit('recall');
    raw.emit('save');
    raw.emit('save', { sessionId: 5 });
    raw.emit('trouble', {});
    raw.emit('recall', {}, () => {});
    raw.emit('host', { evil: true });
    const joined = await join(c, 'Still works');
    assert.ok(joined.ok);
    raw.emit('input', [NaN, null, {}, 'x', Infinity, 1, 1]);
    await sleep(80);
    assert.ok(Number.isFinite(app.game.players.get(joined.you)!.body.x));
  });
});

describe('validation', () => {
  test('join requests', () => {
    assert.equal(parseJoin({ sessionId: 'short', name: 'Dave' }), null);
    assert.equal(parseJoin({ sessionId: SESSION, name: '   ' }), null);
    assert.equal(parseJoin({ sessionId: SESSION, name: ' Dave ' })!.name, 'Dave');
  });

  test('unknown costumes and colours are ignored', () => {
    const look = (costume: unknown, color: unknown) =>
      parseJoin({ sessionId: SESSION, name: 'Dave', look: { costume, color } })!.look;
    assert.deepEqual(look('elf', PLAYER_COLORS[0]), { costume: 'elf', color: PLAYER_COLORS[0] });
    assert.equal(look('constructor', PLAYER_COLORS[0]), undefined);
    assert.equal(look('elf', 'red'), undefined);
  });

  test('photos are measured before being accepted', () => {
    const photo = jpeg(1);
    assert.deepEqual(jpegSize(photo), { width: 256, height: 256 });
    assert.equal(jpegSize(photo.subarray(0, 12)), null);
    assert.equal(jpegSize(Buffer.from('not a jpeg at all')), null);
    assert.ok(parsePhotos({ happy: photo, angry: photo, shocked: photo }));
    assert.equal(parsePhotos({ happy: photo, angry: photo }), null);
    const swap = (bad: unknown) => parsePhotos({ happy: photo, angry: bad, shocked: photo });
    assert.equal(swap(jpeg(1, 60000)), null, 'claims to be enormous');
    assert.equal(swap(Buffer.concat([photo, Buffer.alloc(PHOTO.maxBytes)])), null, 'too many bytes');
    assert.equal(swap('text'), null);
  });

  test('inputs are clamped to sane values', () => {
    const parsed = parseInput([1, 99, -99, 1, 0, 1, 0])!;
    assert.equal(parsed.moveX, 1);
    assert.equal(parsed.moveZ, -1);
    assert.equal(parseInput([0, 0, 0, 0, 0, 0, 0]), null);
    assert.equal(parseInput([1.5, 0, 0, 0, 0, 0, 0]), null);
  });
});
