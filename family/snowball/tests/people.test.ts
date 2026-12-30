/** Remembering players' names and faces in a file. */
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { PLAYER_COLORS } from '../shared/config.ts';
import type { Look } from '../shared/look.ts';
import { People } from '../server/people.ts';
import { jpeg } from './helpers.ts';

let folder: string;
let file: string;
const look: Look = { costume: 'reindeer', color: PLAYER_COLORS[3]! };
const photos = { happy: jpeg(1), angry: jpeg(2), shocked: jpeg(3) };

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'snowball-people-'));
  file = path.join(folder, 'data', 'players.json');
});
afterEach(() => rmSync(folder, { recursive: true }));

test('everything survives a restart', async () => {
  const before = new People(file);
  const { photosId } = before.remember('session-aaaaaaaaaaaa', { name: 'Jo', look, photos });
  before.remember('session-bbbbbbbbbbbb', { name: 'Max', look, photos: null });
  await before.saved();

  const after = new People(file);
  assert.equal(after.size, 2);
  assert.equal(after.withPhotos, 1);
  const jo = after.get('session-aaaaaaaaaaaa')!;
  assert.deepEqual({ ...jo, lastSeen: 0 }, { name: 'Jo', look, photos, photosId, lastSeen: 0 });
  // Windows has no such permissions: there, access depends on the folder.
  if (process.platform !== 'win32') {
    assert.equal(statSync(file).mode & 0o077, 0, 'other users of this computer cannot read it');
  }
});

test('leaving photos out keeps them; null deletes them from the file too', async () => {
  const people = new People(file);
  const id = 'session-aaaaaaaaaaaa';
  const first = people.remember(id, { name: 'Jo', look, photos });
  const second = people.remember(id, { name: 'Joanna' });
  assert.equal(second.photosId, first.photosId);
  assert.deepEqual(second.look, look);
  people.remember(id, { name: 'Joanna', photos: null });
  await people.saved();
  assert.equal(new People(file).withPhotos, 0);
  assert.ok(!readFileSync(file, 'utf8').includes(photos.happy.toString('base64')));
});

test('a damaged file is set aside, not lost or fatal', (t) => {
  t.mock.method(console, 'error', () => {});
  const bad = path.join(folder, 'bad.json');
  writeFileSync(bad, '{"people": {"session-');
  assert.equal(new People(bad).size, 0);
  assert.ok(readdirSync(folder).includes('bad.json.damaged'));
});

test('the number of people is limited, dropping whoever was seen longest ago', (t) => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now++);
  const people = new People(null);
  for (let i = 0; i < 205; i++) people.remember(`session-number-${1000 + i}`, { name: `P${i}` });
  assert.equal(people.size, 200);
  assert.equal(people.get('session-number-1000'), undefined);
  assert.ok(people.get('session-number-1204'));
});
