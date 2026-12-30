/** The phone's menu, and other ways back to a good place. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { devices, type Browser, type Page } from 'playwright-core';
import {
  acceptRules, type App, joinAs, jumpBackIn, launch, SETUP_MS, startApp, tap, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let port: number;
let page: Page;
let errors: string[];
const folder = mkdtempSync(join(tmpdir(), 'snowball-menu-'));
const peopleFile = join(folder, 'players.json');
const ann = () => [...app.game.players.values()].find((p) => p.name === 'Ann')!;
const playing = () => until('Ann is playing', () => Boolean(ann()?.active));

before(async () => {
  let url: string;
  [browser, { app, url, port }] = await Promise.all([launch(), startApp(0, peopleFile)]);
  page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  errors = watchForErrors(page);
  await page.goto(url);
  await joinAs(page, 'Ann');
  await playing();
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
  rmSync(folder, { recursive: true });
});

test('opening and closing the menu does not disturb the game', async () => {
  await tap(page, 'Menu');
  // Drawn sideways to match the game, and all of it on the screen.
  const box = (await page.locator('#menu .card').boundingBox())!;
  const screen = page.viewportSize()!;
  assert.ok(box.height > box.width && box.x >= 0 && box.y >= 0);
  assert.ok(box.x + box.width <= screen.width && box.y + box.height <= screen.height);
  assert.ok(Math.abs(box.x + box.width / 2 - screen.width / 2) < 2, 'in the middle');
  await tap(page, 'Keep playing');
  assert.equal(await page.locator('#menu').isVisible(), false);
  assert.ok(ann().active);
  assert.equal(ann().stats.thrown, 0);
});

test('leaving and coming back keeps the score', async () => {
  ann().score = 7;
  await tap(page, 'Menu');
  await tap(page, 'Leave the game');
  await page.getByText('Welcome back, Ann!').waitFor();
  await until('she has left the village', () => !ann().active);
  await jumpBackIn(page);
  await playing();
  assert.equal(ann().score, 7);
});

test('changing costume goes straight to the photos and back into the game', async () => {
  await tap(page, 'Menu');
  await tap(page, 'New photos or costume');
  await page.getByText('Time to pull some faces!').waitFor();
  await tap(page, /^Skip/);
  await tap(page, 'Snowman');
  await tap(page, /^(Next|Let's play!)$/);
  await acceptRules(page);
  await playing();
  assert.equal(ann().costume, 'snowman');
  assert.equal(ann().score, 7);
});

test('reloading returns to the welcome screen', async () => {
  await tap(page, 'Menu');
  await tap(page, 'Reload the page');
  await page.getByText('Welcome back, Ann!').waitFor();
  // There, the menu only offers what makes sense.
  await tap(page, 'Menu');
  assert.equal(await page.getByRole('button', { name: 'Leave the game' }).isVisible(), false);
  await tap(page, 'Close');
});

test('a page left open from before an update refreshes itself', async () => {
  await jumpBackIn(page);
  await playing();
  await page.evaluate(() => (document.querySelector<HTMLMetaElement>('meta[name=version]')!.content = 'older'));
  await app.close();
  ({ app } = await startApp(port, peopleFile));
  await page.getByText('Welcome back, Ann!').waitFor();
  assert.notEqual(await page.locator('meta[name=version]').getAttribute('content'), 'older');
});

test('someone else can use the same phone', async () => {
  await tap(page, "I'm someone else");
  await page.getByLabel("What's your name?").waitFor();
  assert.equal(await page.getByLabel("What's your name?").inputValue(), '');
  await joinAs(page, 'Ben');
  await until('Ben is playing', () => app.game.activePlayers.some((p) => p.name === 'Ben'));
  assert.equal(app.people.size, 2, 'Ann is still remembered');
});

test('nothing went wrong along the way', () => assert.deepEqual(errors, []));
