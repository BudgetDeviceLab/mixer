import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { devices, type Browser, type Page } from 'playwright-core';
import { PLAYER } from '../shared/config.ts';
import { sweepColliders } from '../shared/colliders.ts';
import { forwardX, forwardZ } from '../shared/math.ts';
import { COLLIDERS } from '../shared/world.ts';
import { NavGrid } from '../server/bots/nav.ts';
import type { Player } from '../server/game.ts';
import {
  type App, type Fingers, joinAs, jumpBackIn, launch, SETUP_MS, startApp, touchscreen, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let url: string;
let port: number;
let page: Page;
let fingers: Fingers;
let errors: string[];
const dave = (): Player => [...app.game.players.values()].find((p) => p.name === 'Dave')!;

before(async () => {
  [browser, { app, url, port }] = await Promise.all([launch(), startApp()]);
  // Held upright, as phones are when scanning a QR code.
  const context = await browser.newContext({ ...devices['iPhone 14'] });
  page = await context.newPage();
  fingers = await touchscreen(page);
  errors = watchForErrors(page);
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
});

test('skipping the photos leads into the game, drawn sideways', async () => {
  await page.goto(url);
  await joinAs(page, 'Dave');
  await until('the player is in the village', () => app.game.activePlayers.length === 1);
  await page.locator('#game.sideways').waitFor();
  const size = await page.evaluate(() => {
    const el = document.getElementById('game')!;
    return { w: el.offsetWidth, h: el.offsetHeight };
  });
  assert.ok(size.w > size.h, 'the game is landscape');
  await until('the village appears', async () => (await page.locator('#score-name').textContent()) === 'Dave');
});

test('moving, aiming and throwing all work at the same time', async () => {
  const button = await page.evaluate(() => {
    const r = document.getElementById('throw')!.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const width = page.viewportSize()!.width;
  const b = { x: button.y, y: width - button.x };
  const start = { ...dave().body };

  const stick = { id: 1, x: 120, y: 250 };
  await fingers('touchStart', [stick]);
  const pushed = { ...stick, y: stick.y - 70 };
  await fingers('touchMove', [pushed]);
  await sleep(300);
  // The right thumb presses the throw button and keeps dragging to aim.
  const thumb = { id: 2, ...b };
  await fingers('touchStart', [pushed, thumb]);
  for (let i = 1; i <= 12; i++) {
    await fingers('touchMove', [pushed, { ...thumb, x: thumb.x - i * 8 }]);
    await sleep(16);
  }
  await sleep(300);
  const { body, stats } = dave();
  assert.ok(Math.hypot(body.x - start.x, body.z - start.z) > 0.5, 'moved');
  assert.ok(Math.abs(body.yaw - start.yaw) > 0.3, 'turned');
  assert.equal(stats.thrown, 1, 'threw once');

  await fingers('touchEnd', []);
  await sleep(400);
  assert.ok(Math.hypot(dave().body.vx, dave().body.vz) < 0.01, 'stops when released');
});

test('hitting someone, and being hit, shows on the phone', async () => {
  const me = dave();
  const range = 5;
  const [fx, fz] = [forwardX(me.body.yaw), forwardZ(me.body.yaw)];
  // Stand somewhere with a clear view ahead, with a target in it.
  const nav = new NavGrid(COLLIDERS);
  const spot = [...nav.open.keys()].filter((i) => nav.open[i]).map((i) => nav.centre(i)).find((p) => {
    const to = { x: p.x + fx * range, z: p.z + fz * range };
    return nav.canWalkStraight(p, to) &&
      !sweepColliders({ ...p, y: PLAYER.eyeHeight }, { ...to, y: 1 }, 0.3, COLLIDERS);
  })!;
  const target = app.game.addPlayer('Target');
  Object.assign(target.body, { x: spot.x + fx * range, z: spot.z + fz * range });
  Object.assign(me.body, spot);
  me.protectedUntil = target.protectedUntil = 0;
  await sleep(600);

  // Aim was left pointing wherever; level it by dragging to a known pitch.
  const drag = { id: 3, x: 560, y: 180 };
  await fingers('touchStart', [drag]);
  await fingers('touchMove', [{ ...drag, y: drag.y + me.body.pitch / (0.0062 * 0.7) }]);
  await fingers('touchEnd', []);
  await sleep(250);
  await page.locator('#throw').tap();
  await until('the hit is scored', () => me.score === 1);
  await until('the phone shows it', async () => (await page.locator('#score-value').textContent()) === '1');
  await page.getByText('You hit Target!').waitFor();

  app.game.queueInput(target, {
    seq: 1, moveX: 0, moveZ: 0, yaw: Math.atan2(fx, fz), pitch: 0, fire: true, viewTime: app.game.time,
  });
  await page.getByText('Target got you!').waitFor({ timeout: 3000 });
  assert.ok((await page.locator('.splat').count()) > 0);
  app.game.remove(target);
});

test('refreshing keeps the same player and score', async () => {
  const { id } = dave();
  await page.reload();
  await until('they leave', () => !dave().active);
  await page.getByText('Welcome back, Dave!').waitFor();
  await jumpBackIn(page);
  await until('they return', () => dave().active);
  assert.equal(dave().id, id);
  await until('the score is back', async () => (await page.locator('#score-value').textContent()) === '1');
});

test('rejoins by itself after the server restarts', async () => {
  await app.close();
  await page.getByText('Reconnecting').waitFor();
  ({ app } = await startApp(port));
  await until('they are back', () => app.game.activePlayers.length === 1, 15);
  await page.locator('#notice').waitFor({ state: 'hidden' });
  assert.equal(app.game.activePlayers[0]!.name, 'Dave');
});

test('nothing went wrong along the way', () => assert.deepEqual(errors, []));
