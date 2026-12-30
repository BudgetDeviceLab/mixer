/** Winning, as seen on the television and on phones. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { devices, type Browser, type Page } from 'playwright-core';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, ServerToClient } from '../shared/protocol.ts';
import {
  type App, joinAs, jumpBackIn, launch, SETUP_MS, shareOfPixels, startApp, tap, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let tv: Page;
let phone: Page;
let rosie: Socket<ServerToClient, ClientToServer>;
const errors: string[][] = [];
const find = (name: string) => app.game.activePlayers.find((p) => p.name === name)!;

/** Puts two players face to face, one hit away from winning. */
function hit(from: string, to: string): void {
  const [a, b] = [find(from), find(to)];
  a.score = app.game.rules.pointsToWin! - 1;
  Object.assign(a.body, { x: 0, z: -23.5, yaw: -Math.PI / 2, pitch: 0, cooldown: 0 });
  Object.assign(b.body, { x: 4, z: -23.5 });
  for (const h of b.history) Object.assign(h, { x: 4, z: -23.5 });
  b.protectedUntil = 0;
  app.game.queueInput(a, {
    seq: a.lastSeq + 1000, moveX: 0, moveZ: 0, yaw: -Math.PI / 2, pitch: 0, fire: true, viewTime: app.game.time,
  });
}

before(async () => {
  let url: string;
  [browser, { app, url }] = await Promise.all([
    launch(), startApp(0, null, { pointsToWin: 50, playAgainAfterMs: 2500 }),
  ]);
  // Rosie has a pink photograph, and no page of her own.
  const booth = await browser.newPage({ viewport: { width: 256, height: 256 } });
  await booth.setContent('<body style="background:#e99">');
  const photo = await booth.screenshot({ type: 'jpeg', quality: 90 });
  await booth.close();
  const jpeg = photo.buffer.slice(photo.byteOffset, photo.byteOffset + photo.length) as ArrayBuffer;
  rosie = io(url, { transports: ['websocket'] });
  rosie.emit('join', {
    sessionId: 'session-rosie-rosie', name: 'Rosie', photos: { happy: jpeg, angry: jpeg, shocked: jpeg },
  }, () => {});

  tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  phone = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  errors.push(watchForErrors(tv), watchForErrors(phone));
  await Promise.all([tv.goto(`${url}/host`), phone.goto(url)]);
  await joinAs(phone, 'Gus');
  await until('everyone has arrived', () => app.game.activePlayers.length === 2);
  await until('the phone is playing', () => find('Gus').lastSeq > 0);
}, { timeout: SETUP_MS });
after(async () => {
  rosie.disconnect();
  await browser.close();
  await app.close();
});

test('phones show who won, with no way to start again just yet', async () => {
  await tv.getByText('First to 50 wins the trophy!').waitFor();
  hit('Rosie', 'Gus');
  await phone.getByRole('heading', { name: 'Rosie wins!' }).waitFor();
  assert.ok(await phone.getByText(/^Next game in \d/).isVisible());
  assert.equal(await phone.locator('#play-again').isVisible(), false);
  assert.equal(await phone.locator('#throw').isVisible(), false);
});

test("the television shows a trophy with the winner's own face on it", async () => {
  await tv.getByRole('heading', { name: 'Rosie wins!' }).waitFor();
  // Once it swings round to face us, there should be nothing but photograph in a
  // box this size. (The curve of the cup once poked through the forehead.)
  await until('all of the face can be seen', async () => (await shareOfPixels(
    tv, { x: 1280 * 0.39 - 58, y: 720 * 0.28 - 62, width: 116, height: 124 },
    (r, g, b) => r > 200 && Math.abs(g - 153) < 45 && Math.abs(b - 153) < 45,
  )) > 0.98);
});

test('any phone can start a new game after the wait', async () => {
  await tap(phone, 'Play again');
  await until('a new game has begun', () => app.game.victory === null);
  assert.deepEqual(app.game.activePlayers.map((p) => p.score), [0, 0]);
  await phone.getByText('New game!').waitFor();
  await phone.getByText('Default Rules: First to 50 wins').waitFor();
  await phone.locator('#throw').waitFor();
  await until('the trophy has gone', async () => !(await tv.locator('#victory').isVisible()));
});

test('the phone still works in the new game', async () => {
  const { thrown } = find('Gus').stats;
  await phone.locator('#throw').tap();
  await until('the throw arrives', () => find('Gus').stats.thrown === thrown + 1);
});

test('the winner is told that they won, even after a refresh', async () => {
  await sleep(500);
  hit('Gus', 'Rosie');
  await phone.getByRole('heading', { name: 'You win!' }).waitFor();
  await phone.reload();
  await jumpBackIn(phone);
  await phone.getByRole('heading', { name: 'You win!' }).waitFor();
  await tap(phone, 'Play again');
  await until('a new game has begun', () => app.game.victory === null);
});

test('a win in the very moment of arriving is not missed', async () => {
  await phone.reload();
  await until('Gus has left', () => app.game.activePlayers.length === 1);
  const { game } = app;
  const enter = game.enter;
  game.enter = (player) => {
    enter.call(game, player);
    setImmediate(() => game['win'](find('Rosie')));
  };
  await jumpBackIn(phone);
  await phone.getByRole('heading', { name: 'Rosie wins!' }).waitFor();
  game.enter = enter;
});

test('nothing went wrong along the way', () => assert.deepEqual(errors.flat(), []));
