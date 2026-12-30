import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUDIENCE, Room } from '../host/room.ts';
import { isSessionId } from '../shared/messages.ts';

/** Stands in for a connection, and records what it was told. */
function connection() {
  const rooms = new Set<string>();
  const heard: string[] = [];
  return {
    rooms,
    heard,
    join: (room: string) => rooms.add(room),
    leave: (room: string) => rooms.delete(room),
    emit: (event: string) => heard.push(event),
  };
}
const room = () => new Room<string, ReturnType<typeof connection>>();

test('someone who leaves and comes back is still the same player', () => {
  const r = room();
  const [first, second] = [connection(), connection()];
  r.sit('dave', first, 'Dave');
  assert.ok(first.rooms.has(AUDIENCE));
  assert.equal(r.leave(first), 'Dave');
  assert.equal(first.rooms.size, 0);
  assert.equal(r.playerOf(first), undefined);
  assert.equal(r.playerAt('dave'), 'Dave', 'the seat is kept');
  assert.equal(r.sit('dave', second, r.playerAt('dave')!), null, 'nobody was replaced');
  assert.equal(r.playerOf(second), 'Dave');
});

test('the newest connection wins, and the old one can no longer play or leave for them', () => {
  const r = room();
  const [old, newer] = [connection(), connection()];
  r.sit('dave', old, 'Dave');
  assert.equal(r.sit('dave', newer, 'Dave'), old);
  assert.deepEqual(old.heard, ['replaced']);
  assert.equal(old.rooms.size, 0);
  assert.equal(r.playerOf(old), undefined);
  assert.equal(r.leave(old), undefined);
  assert.equal(r.playerOf(newer), 'Dave');
});

test('joining twice on one connection does not replace anyone', () => {
  const r = room();
  const phone = connection();
  r.sit('dave', phone, 'Dave');
  assert.equal(r.sit('dave', phone, 'Dave'), null);
  assert.deepEqual(phone.heard, []);
  assert.ok(phone.rooms.has(AUDIENCE));
});

test('a phone passed to someone else gives up the first seat', () => {
  const r = room();
  const phone = connection();
  r.sit('dave', phone, 'Dave');
  r.sit('ann', phone, 'Ann');
  assert.equal(r.playerOf(phone), 'Ann');
  r.leave(phone);
  assert.equal(r.playerAt('dave'), 'Dave');
});

test('spectators hear everything without having a player', () => {
  const r = room();
  const tv = connection();
  r.watch(tv);
  assert.ok(tv.rooms.has(AUDIENCE));
  assert.equal(r.leave(tv), undefined);
});

test('session ids have to be long enough to be secret', () => {
  assert.equal(isSessionId('a'.repeat(32)), true);
  for (const bad of ['short', 'a'.repeat(65), 'has spaces in it now', null, 5]) assert.equal(isSessionId(bad), false);
});
