/** Learning the controls before the first game. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { devices, type Browser, type Page } from 'playwright-core';
import {
  type App, type Fingers, jumpBackIn, launch, register, SETUP_MS, shareOfPixels, startApp, tap, touchscreen, until,
  watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let url: string;
let page: Page;
let fingers: Fingers;
let errors: string[];
const lesson = () => page.locator('#game').getAttribute('data-lesson');
const reached = (name: string | null) => until(`the lesson is ${name}`, async () => (await lesson()) === name);
const playing = () => until('they are in the village', () => app.game.activePlayers.length === 1);

before(async () => {
  [browser, { app, url }] = await Promise.all([launch(), startApp()]);
  page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  fingers = await touchscreen(page);
  errors = watchForErrors(page);
  await page.goto(url);
  await register(page, 'Nan');
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
});

test('a thumb on the left walks to the present', async () => {
  await page.getByText('Use your left thumb').waitFor();
  assert.equal(app.game.players.size, 0, 'nobody else is involved');
  await fingers('touchStart', [{ id: 1, x: 110, y: 260 }]);
  await fingers('touchMove', [{ id: 1, x: 110, y: 190 }]);
  await reached('aim');
  await fingers('touchEnd', []);
});

test('an arrow points the way to the snowman, and dragging that way finds it', async () => {
  await page.locator('#look-right').waitFor();
  const thumb = { id: 2, x: 480, y: 200 };
  await fingers('touchStart', [thumb]);
  while ((await lesson()) === 'aim' && thumb.x < 780) {
    if ((await page.locator('#reticle.likely').count()) === 0) thumb.x += 6;
    await fingers('touchMove', [thumb]);
    await sleep(16);
  }
  await fingers('touchEnd', []);
  assert.equal(await lesson(), 'throw', 'one swipe is enough');
  assert.equal(await page.locator('#look-right').isVisible(), false);
});

test('there really is a snowman to be seen', async () => {
  const { width, height } = page.viewportSize()!;
  await page.addStyleTag({ content: '#reticle { opacity: 0 }' });
  // It wears a red scarf, in the middle of the screen now that we're aiming at it.
  const red = await shareOfPixels(
    page, { x: width / 2 - 50, y: height / 2 - 50, width: 100, height: 100 },
    (r, g, b) => r > 120 && g < 70 && b < 80,
  );
  assert.ok(red > 0.005, `${red} of the middle is red`);
});

test('hitting it leads into the game', async () => {
  await page.locator('#throw').tap();
  await reached('done');
  await page.getByText('Great shot!').waitFor();
  await playing();
  await reached(null);
  assert.equal(await page.locator('#lesson').isVisible(), false);
  assert.equal(app.game.activePlayers[0]!.stats.thrown, 0, 'practice throws stay in practice');
});

test('it is only shown once, unless asked for', async () => {
  await page.reload();
  await jumpBackIn(page);
  await playing();
  await page.locator('#score').waitFor();
  assert.equal(await page.locator('#lesson').isVisible(), false);

  await tap(page, 'Menu');
  await tap(page, 'Practice the controls');
  await reached('move');
  await until('they have left the village', () => app.game.activePlayers.length === 0);
  await tap(page, 'Skip training');
  await playing();
});

test('nothing went wrong along the way', () => assert.deepEqual(errors, []));
