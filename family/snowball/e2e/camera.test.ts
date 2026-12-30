/** Taking photos with a pretend camera, and what becomes of them. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { devices, type Browser, type Page } from 'playwright-core';
import {
  acceptRules, type App, coloursOf, facePicture, jumpBackIn, launch, SETUP_MS, startApp, tap, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let url: string;
let port: number;
const folder = mkdtempSync(join(tmpdir(), 'snowball-'));
const recording = join(folder, 'camera.mjpeg');
const peopleFile = join(folder, 'players.json');
let errors: string[];

before(async () => {
  [browser, { app, url, port }] = await Promise.all([
    launch(
      '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${recording}`,
    ),
    startApp(0, peopleFile),
  ]);
  const picture = await facePicture(browser);
  writeFileSync(recording, Buffer.concat(Array(5).fill(picture)));
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
  rmSync(folder, { recursive: true });
});

const player = (name: string) => [...app.game.players.values()].find((p) => p.name === name);

let jo: Page;

test('three photos and a costume go from the camera to the game', async () => {
  const context = await browser.newContext({ ...devices['Pixel 7'], permissions: ['camera'] });
  jo = await context.newPage();
  errors = watchForErrors(jo);
  await jo.goto(url);
  await jo.getByLabel("What's your name?").fill('Jo');
  await tap(jo, 'Next');
  await tap(jo, 'Turn on the camera');
  for (const words of ['best Christmas smile', 'snowball fighting face', 'hit you in the face']) {
    await jo.getByText(words).waitFor();
    await until('the camera is running', () =>
      jo.evaluate(() => (document.getElementById('camera') as HTMLVideoElement).videoWidth > 0));
    await tap(jo, 'Take the photo');
  }
  await jo.getByText('Looking good!').waitFor();
  assert.equal(await jo.evaluate(() => (document.getElementById('camera') as HTMLVideoElement).srcObject), null);

  // Redo one, which goes straight back to the review.
  await tap(jo, 'Retake Fierce');
  await jo.getByText('snowball fighting face').waitFor();
  await tap(jo, 'Take the photo');

  // Even now, before joining, another window knows them.
  const other = await context.newPage();
  await other.goto(url);
  await other.getByText('Welcome back, Jo!').waitFor();
  assert.equal(await other.evaluate(() => (document.getElementById('welcome-face') as HTMLImageElement).naturalWidth), 256);
  await other.close();

  await tap(jo, 'Looks great!');
  await tap(jo, 'Elf');
  await tap(jo, /^(Next|Let's play!)$/);
  await acceptRules(jo);
  await tap(jo, 'Skip training');
  await until('they are in the village', () => Boolean(player('Jo')?.active));
  assert.equal(player('Jo')!.costume, 'elf');

  const { size, pixels } = await coloursOf(jo, player('Jo')!.photos!, [[0.3, 0.5], [0.7, 0.5], [0.02, 0.02]]);
  assert.deepEqual(size, [256, 256]);
  const [left, right, corner] = pixels as [number[], number[], number[]];
  assert.ok(left[1]! > left[0]!, 'the photo is not mirrored, although the preview is');
  assert.ok(right[0]! > right[1]!);
  assert.ok(corner[2]! < corner[0]!, 'the room behind has been painted over');
});

test('the television shows the photos, even if loading them fails at first', async () => {
  const tv = await browser.newPage();
  const loaded = new Set<string>();
  tv.on('response', (r) => r.ok() && r.url().includes('/photos/') && loaded.add(r.url()));
  let failures = 3;
  await tv.route('**/photos/**', (route) => (failures-- > 0 ? route.abort() : route.continue()));
  await tv.goto(`${url}/host`);
  await until('all three have loaded', () => loaded.size === 3);
  await tv.close();
});

test('the browser controls are hidden, with a way back after leaving', async () => {
  const full = () => jo.evaluate(() => Boolean(document.fullscreenElement));
  await until('the game fills the screen', full);
  const button = jo.locator('#fullscreen');
  assert.equal(await button.isVisible(), false);
  await jo.evaluate(() => document.exitFullscreen());
  await button.tap();
  await until('it fills the screen again', full);
  assert.equal(player('Jo')!.stats.thrown, 0, 'the button does not throw snowballs');
});

test('photos come back after a refresh, and after the server restarts', async () => {
  const id = player('Jo')!.photos;
  // Loaded twice: a copy to send again later, and the ones on show.
  let loads = 0;
  jo.on('response', (r) => r.url().endsWith('/shocked.jpg') && loads++);
  await jo.reload();
  await jo.getByText('Welcome back, Jo!').waitFor();
  await jumpBackIn(jo);
  await until('the photos have loaded', () => loads === 2);
  await until('they return', () => player('Jo')!.active);
  assert.equal(player('Jo')!.photos, id);

  await app.close();
  ({ app } = await startApp(port));
  await until('they are back', () => Boolean(player('Jo')?.active), 15);
  assert.equal(player('Jo')!.photos, id);
  assert.equal(app.people.withPhotos, 1);
});

test('photos survive a restart even if the phone was not there to see it', async () => {
  const id = player('Jo')!.photos;
  const context = jo.context();
  await jo.close();
  await app.close();
  ({ app } = await startApp(port, peopleFile));
  const page = await context.newPage();
  await page.goto(url);
  await page.getByText('Welcome back, Jo!').waitFor();
  await jumpBackIn(page);
  await until('they are back', () => Boolean(player('Jo')?.active));
  assert.equal(player('Jo')!.photos, id);
  assert.equal(player('Jo')!.costume, 'elf');
});

test('nothing went wrong along the way', () => assert.deepEqual(errors, []));
