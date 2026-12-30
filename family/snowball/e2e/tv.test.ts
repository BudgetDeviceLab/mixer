import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser, Page } from 'playwright-core';
import { type App, launch, SETUP_MS, startApp, until, watchForErrors } from './helpers.ts';

let browser: Browser;
let app: App;
let tv: Page;
let errors: string[];
const rows = () => tv.locator('#ranks li').count();

before(async () => {
  let url: string;
  [browser, { app, url }] = await Promise.all([launch(), startApp()]);
  tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  errors = watchForErrors(tv);
  await tv.goto(`${url}/host`);
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
});

test('invites people to join while nobody is playing', async () => {
  await tv.locator('#qr svg').waitFor();
  assert.ok(await tv.getByText('Waiting for players').isVisible());
  assert.match((await tv.locator('#join-url').textContent())!, /:\d+$/);
  assert.equal(await tv.locator('#leaderboard').isVisible(), false);
});

test('B adds a bot and Shift+B removes it', async () => {
  await tv.keyboard.press('b');
  await until('the bot is listed', async () => (await rows()) === 1);
  assert.equal(await tv.getByText('Waiting for players').isVisible(), false);
  await tv.keyboard.press('Shift+B');
  await until('it has gone', async () => (await rows()) === 0);
});

test('the menu adds and removes bots with the mouse', async () => {
  assert.equal(app.bots.count, 0, 'there are none unless asked for');
  await tv.mouse.move(300, 300);
  await tv.getByRole('button', { name: 'Menu' }).click();
  await tv.getByRole('button', { name: 'Add a bot' }).click();
  await tv.getByRole('button', { name: 'Add a bot' }).click();
  await until('both are counted', async () => (await tv.locator('#bot-count').textContent()) === '2');
  await tv.getByRole('button', { name: 'Remove all' }).click();
  await until('both have gone', async () => (await rows()) === 0);
  assert.equal(app.bots.count, 0);
  await tv.keyboard.press('Escape');
  assert.equal(await tv.locator('#menu').isVisible(), false);
});

test('names are shown as text, never as HTML', async () => {
  const sneaky = app.game.addPlayer('<img src=x>');
  await until('they are listed', async () => (await rows()) === 1);
  assert.equal(await tv.locator('#ranks span').textContent(), '<img src=x>');
  app.game.remove(sneaky);
});

test('a full leaderboard leaves the QR code clear', async () => {
  for (let i = 0; i < 8; i++) await tv.keyboard.press('b');
  await until('all are listed', async () => (await rows()) === 8);
  const board = (await tv.locator('#leaderboard').boundingBox())!;
  const card = (await tv.locator('#join-card').boundingBox())!;
  assert.ok(board.y + board.height <= card.y, `${board.y + board.height} is below ${card.y}`);
});

test('reports the action and keeps score', async () => {
  await until('a hit is announced', async () => (await tv.locator('#feed p', { hasText: ' hit ' }).count()) > 0, 40);
  await until('it is on the board', async () => {
    const top = await tv.locator('#ranks li b').first().textContent();
    return Number(top) > 0;
  });
});

test('starting a new game asks first', async () => {
  const total = () => app.game.activePlayers.reduce((sum, p) => sum + p.score, 0);
  await tv.keyboard.press('r');
  await tv.keyboard.press('n');
  assert.ok(total() > 0);
  // Stop the fighting so that the zero stays put.
  while (app.bots.remove());
  const survivor = app.game.addPlayer('Survivor');
  survivor.score = 3;
  await tv.mouse.move(310, 310);
  await tv.getByRole('button', { name: 'Menu' }).click();
  await tv.getByRole('button', { name: 'New game' }).click();
  assert.ok(await tv.getByText('Start a new game?').isVisible());
  await tv.getByRole('button', { name: 'Default Rules' }).click();
  await until('scores are zero', () => survivor.score === 0);
});

test('a new game can have other rules', async () => {
  await tv.keyboard.press('r');
  await tv.keyboard.press('2');
  await tv.getByText('Last one standing wins the trophy!').waitFor();
  assert.equal(app.game.rules.id, 'advanced');
  await until('everyone starts with 100', async () => (await tv.locator('#ranks li b').first().textContent()) === '100');
  // Yes means the same again.
  await tv.keyboard.press('r');
  await tv.keyboard.press('y');
  await sleep(150);
  assert.equal(app.game.rules.id, 'advanced');
  await tv.keyboard.press('r');
  await tv.keyboard.press('1');
  await tv.getByText('First to 100 wins the trophy!').waitFor();
});

test('nothing went wrong along the way', () => assert.deepEqual(errors, []));
