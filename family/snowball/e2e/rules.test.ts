/** Choosing the rules, and playing until one is left standing. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devices, type Browser, type Page } from 'playwright-core';
import type { Player } from '../server/game.ts';
import {
  type App, joinAs, jumpBackIn, launch, SETUP_MS, startApp, tap, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let tv: Page;
let ann: Page;
let ben: Page;
let cat: Page;
const errors: string[][] = [];
const find = (name: string) => [...app.game.players.values()].find((p) => p.name === name)!;
const score = (page: Page) => page.locator('#score-value').textContent();

/** Puts two players face to face, and has one throw. */
async function hit(from: string, to: string): Promise<void> {
  const [a, b] = [find(from), find(to)];
  const { timesHit } = b.stats;
  Object.assign(a.body, { x: 0, z: -23.5, yaw: -Math.PI / 2, pitch: 0, cooldown: 0 });
  Object.assign(b.body, { x: 4, z: -23.5 });
  for (const h of b.history) Object.assign(h, { x: 4, z: -23.5 });
  for (const p of app.game.fighters as Player[]) if (p !== a && p !== b) Object.assign(p.body, { x: -15, z: -23.5 });
  b.protectedUntil = 0;
  app.game.queueInput(a, {
    seq: a.lastSeq + 1000, moveX: 0, moveZ: 0, yaw: -Math.PI / 2, pitch: 0, fire: true, viewTime: app.game.time,
  });
  await until(`${from} hits ${to}`, () => b.stats.timesHit === timesHit + 1);
}

before(async () => {
  let url: string;
  [browser, { app, url }] = await Promise.all([
    launch(), startApp(0, null, { startingPoints: 2, playAgainAfterMs: 1500 }),
  ]);
  tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const phone = async () => (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  [ann, ben, cat] = await Promise.all([phone(), phone(), phone()]);
  for (const page of [tv, ann, ben, cat]) errors.push(watchForErrors(page));
  await Promise.all([tv.goto(`${url}/host`), ...[ann, ben, cat].map((p) => p.goto(url))]);
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
});

/** As far as the last step before playing. */
async function reachRules(page: Page, name: string): Promise<void> {
  await page.getByLabel("What's your name?").fill(name);
  await tap(page, 'Next');
  await tap(page, /^Skip/);
  await tap(page, 'Next');
  await page.getByText('Which rules?').waitFor();
}

test('the first one in picks the rules for everybody', async () => {
  await reachRules(ann, 'Ann');
  await reachRules(ben, 'Ben');
  await ann.getByText('first to 100 wins').waitFor();
  assert.equal(await ann.locator('[data-rules=default]').getAttribute('aria-pressed'), 'true');
  await tap(ann, 'Advanced Rules');
  assert.equal(await ann.locator('[data-rules=default]').first().getAttribute('aria-pressed'), 'false');
  assert.equal(app.game.rules.id, 'default', 'nothing is decided yet');
  await tap(ann, "Let's play!");
  await until('the rules change', () => app.game.rules.id === 'advanced');
});

test('anyone still deciding is told', async () => {
  await ben.getByText('The rules are set!').waitFor();
  assert.equal(await ben.locator('#rules-choices button').count(), 1);
  assert.ok(await ben.getByRole('button', { name: 'Advanced Rules' }).isVisible());
  await tap(ben, "Let's play!");
  await Promise.all([ann, ben].map((page) => tap(page, 'Skip training')));
  await until('both are playing', () => app.game.fighters.length === 2);
  assert.equal(app.game.rules.id, 'advanced');
});

test('later arrivals go straight in, and are told what is being played', async () => {
  await joinAs(cat, 'Cat');
  await cat.getByText('Advanced Rules: Last one standing wins').waitFor();
  await until('everyone is playing', () => app.game.fighters.length === 3);
  await tv.getByText('Last one standing wins the trophy!').waitFor();
  await until('she starts with 2 points', async () => (await score(cat)) === '2');
  await until('the phones are playing', () => app.game.fighters.every((p) => p.lastSeq > 0));
});

test('being hit costs a point', async () => {
  await hit('Ann', 'Cat');
  await cat.getByText('Ann got you! −1').waitFor();
  await until('the phone shows it', async () => (await score(cat)) === '1');
  assert.equal(await score(ann), '2');
  await until('so does the television', async () =>
    (await tv.locator('#ranks li', { hasText: 'Cat' }).locator('b').textContent()) === '1');
});

test('losing the last one means watching from above', async () => {
  await hit('Ann', 'Cat');
  await cat.getByRole('heading', { name: "You're out!" }).waitFor();
  await cat.getByText('2 still standing').waitFor();
  assert.equal(await cat.locator('#throw').isVisible(), false);
  assert.equal(await ann.locator('#out').isVisible(), false);
  await tv.locator('#feed p', { hasText: 'Ann knocked out Cat' }).waitFor();
  await until('the leaderboard says so', async () =>
    (await tv.locator('#ranks li.out', { hasText: 'Cat' }).locator('b').textContent()) === 'OUT');
});

test('reloading does not get you back in', async () => {
  await cat.reload();
  await jumpBackIn(cat);
  await cat.getByRole('heading', { name: "You're out!" }).waitFor();
  assert.equal(app.game.fighters.length, 2);
});

test('the last one standing wins', async () => {
  await hit('Ben', 'Ann');
  await hit('Ben', 'Ann');
  await ben.getByRole('heading', { name: 'You win!' }).waitFor();
  await ben.getByText('Last one standing, and champion').waitFor();
  await Promise.all([ann, cat, tv].map((page) => page.getByRole('heading', { name: 'Ben wins!' }).waitFor()));
  await ann.getByText('You came 2nd.').waitFor();
  await cat.getByText('You came 3rd.').waitFor();
  assert.equal(await cat.locator('#out').isVisible(), false);
});

test('the next game can have different rules', async () => {
  await cat.locator('#play-again').waitFor();
  assert.equal(await cat.locator('#next-rules [data-rules=advanced]').getAttribute('aria-pressed'), 'true');
  await cat.locator('#next-rules [data-rules=default]').tap();
  await tap(cat, 'Play again');
  await until('a new game has begun', () => app.game.victory === null);
  assert.equal(app.game.rules.id, 'default');
  for (const page of [ann, ben, cat]) await page.getByText('Default Rules: First to 100 wins').waitFor();
  await tv.getByText('First to 100 wins the trophy!').waitFor();
  assert.equal(await tv.locator('#ranks li.out').count(), 0);
  assert.equal(await score(cat), '0');
});

test('those who were out are back in the fight', async () => {
  await cat.locator('#throw').waitFor();
  assert.equal(await cat.locator('#out').isVisible(), false);
  assert.equal(app.game.fighters.length, 3);
  const { thrown } = find('Cat').stats;
  await cat.locator('#throw').tap();
  await until('the throw arrives', () => find('Cat').stats.thrown === thrown + 1);
  await hit('Cat', 'Ann');
  await cat.getByText('You hit Ann! +1').waitFor();
  assert.equal(await score(ann), '0');
});

test('nothing went wrong along the way', () => assert.deepEqual(errors.flat(), []));
