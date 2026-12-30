/** Registering when the camera can't be used, or isn't wanted. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devices, type Browser, type Page } from 'playwright-core';
import {
  acceptRules, type App, coloursOf, facePicture, joinAs, launch, SETUP_MS, startApp, tap, until, watchForErrors,
} from './helpers.ts';

let browser: Browser;
let app: App;
let url: string;
let picture: Buffer;
const errors: string[][] = [];

before(async () => {
  [browser, { app, url }] = await Promise.all([launch(), startApp()]);
  picture = await facePicture(browser);
}, { timeout: SETUP_MS });
after(async () => {
  await browser.close();
  await app.close();
});

async function phone(): Promise<Page> {
  const context = await browser.newContext({ ...devices['iPhone 14'] });
  const page = await context.newPage();
  errors.push(watchForErrors(page));
  await page.goto(url);
  return page;
}
const player = (name: string) => [...app.game.players.values()].find((p) => p.name === name);

test('refusing the camera leads to choosing pictures instead', async () => {
  const page = await phone();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('No', 'NotAllowedError'));
  });
  await page.getByLabel("What's your name?").fill('Sam');
  await tap(page, 'Next');
  await tap(page, 'Turn on the camera');
  await page.getByText("The camera isn't allowed").waitFor();
  const file = { name: 'me.jpg', mimeType: 'image/jpeg', buffer: picture };
  for (const words of ['best Christmas smile', 'snowball fighting face', 'hit you in the face']) {
    await page.getByText(words).waitFor();
    await page.locator('#file-library').setInputFiles(file);
    await page.locator('#zoom').fill('1.5');
    await tap(page, 'Use this photo');
  }
  await tap(page, 'Looks great!');
  await tap(page, /^(Next|Let's play!)$/);
  await acceptRules(page);
  await tap(page, 'Skip training');
  await until('they are in the village', () => Boolean(player('Sam')?.active));
  const { pixels } = await coloursOf(page, player('Sam')!.photos!, [[0.3, 0.5], [0.7, 0.5]]);
  assert.ok(pixels[0]![1]! > pixels[0]![0]! && pixels[1]![0]! > pixels[1]![1]!, 'the middle was kept');
  await page.context().close();
});

test('a file that is not a picture is explained', async () => {
  const page = await phone();
  await page.getByLabel("What's your name?").fill('Max');
  await tap(page, 'Next');
  await page.locator('#file-library').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('?') });
  await page.getByText("couldn't be opened").waitFor();
  await page.context().close();
});

test('skipping gives a cartoon face', async () => {
  const page = await phone();
  await joinAs(page, 'Alex');
  await until('they are in the village', () => Boolean(player('Alex')?.active));
  assert.equal(player('Alex')!.photos, null);
  await page.context().close();
});

test('nothing went wrong along the way', () => assert.deepEqual(errors.flat(), []));
