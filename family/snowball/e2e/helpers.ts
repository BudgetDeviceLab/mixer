/** Starts the real server and drives it with real Chrome. */
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createApp, type AppOptions } from '../server/app.ts';

export type App = Awaited<ReturnType<typeof createApp>>;

export async function startApp(
  port = 0, peopleFile: string | null = null, round?: AppOptions['round'],
): Promise<{ app: App; url: string; port: number }> {
  // Built separately, so that testing never disturbs a game in progress.
  const app = await createApp({ pages: 'built', dist: 'dist-test', peopleFile, round });
  await new Promise<void>((resolve) => app.http.listen(port, resolve));
  const actual = (app.http.address() as AddressInfo).port;
  return { app, port: actual, url: `http://localhost:${actual}` };
}

/** A browser that fails to start would otherwise keep a test waiting forever. */
export const SETUP_MS = 45_000;

/** How Chrome reaches the graphics card. The wrong one means slow software drawing. */
const ANGLE: Partial<Record<NodeJS.Platform, string>> = { darwin: 'metal', win32: 'd3d11' };
const angle = ANGLE[process.platform];

export const launch = (...more: string[]): Promise<Browser> =>
  chromium.launch({
    channel: 'chrome',
    args: [...(angle ? [`--use-angle=${angle}`] : []), '--enable-gpu', '--ignore-gpu-blocklist', ...more],
  });

/** Collects anything that goes wrong on a page, to be asserted empty. */
export function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // Lost connections are expected when a test restarts the server.
    if (m.type() === 'error' && !/WebSocket|ERR_CONNECTION/.test(m.text())) errors.push(`${m.text()} ${m.location().url}`);
  });
  return errors;
}

export async function until(what: string, check: () => boolean | Promise<boolean>, seconds = 10): Promise<void> {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await sleep(40);
  }
  throw new Error(`Timed out waiting until ${what}`);
}

/** Goes through registration without photos, as far as the training. */
export async function register(page: Page, name: string): Promise<void> {
  await page.getByLabel("What's your name?").fill(name);
  await page.getByRole('button', { name: 'Next' }).tap();
  await page.getByRole('button', { name: /^Skip/ }).tap();
  await page.locator('#look-done').tap();
  await acceptRules(page);
}

/** The first one in is asked which rules to use. Stays with whatever they are. */
export async function acceptRules(page: Page): Promise<void> {
  if (await page.locator('#step-rules').isVisible()) await page.locator('#rules-done').tap();
}

/** Returning after a break, or a reload. */
export async function jumpBackIn(page: Page): Promise<void> {
  await tap(page, 'Jump back in!');
  await acceptRules(page);
}

/** Goes straight into the village, without photos or training. */
export async function joinAs(page: Page, name: string): Promise<void> {
  await register(page, name);
  await tap(page, 'Skip training');
}

export const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).tap();

/** A pink face with a green left half, in front of a blue wall. */
export async function facePicture(browser: Browser): Promise<Buffer> {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  await page.setContent(`<body style="margin:0;background:#00f"><div style="position:absolute;left:170px;top:40px;
    width:300px;height:400px;border-radius:50%;background:linear-gradient(90deg,#4a4 50%,#e99 50%)">`);
  const picture = await page.screenshot({ type: 'jpeg', quality: 95 });
  await page.close();
  return picture;
}

/** Fingers currently on the glass, in game coordinates (landscape). */
export type Finger = { id: number; x: number; y: number };
export type Fingers = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Finger[]) => Promise<void>;

/** Real multitouch on an upright phone, where the game is drawn turned 90°. */
export async function touchscreen(page: Page): Promise<Fingers> {
  const session = await page.context().newCDPSession(page);
  const width = page.viewportSize()!.width;
  return async (type, points) => {
    await session.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map((p) => ({ id: p.id, x: width - p.y, y: p.x })),
    });
  };
}

/** The share of pixels in part of the screen that match. */
export async function shareOfPixels(
  page: Page, clip: { x: number; y: number; width: number; height: number },
  matches: (r: number, g: number, b: number) => boolean,
): Promise<number> {
  const picture = (await page.screenshot({ clip })).toString('base64');
  const data = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    return [...ctx.getImageData(0, 0, bitmap.width, bitmap.height).data];
  }, picture);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (matches(data[i]!, data[i + 1]!, data[i + 2]!)) count++;
  return count / (data.length / 4);
}

/** Colours of a stored photo at points given as shares of its size. */
export const coloursOf = (page: Page, id: string, points: [number, number][]) =>
  page.evaluate(async ([src, at]) => {
    const blob = await (await fetch(src as string)).blob();
    const bitmap = await createImageBitmap(blob);
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    const pixel = ([x, y]: [number, number]) => [...ctx.getImageData(x * 256, y * 256, 1, 1).data.slice(0, 3)];
    return { size: [bitmap.width, bitmap.height], pixels: (at as [number, number][]).map(pixel) };
  }, [`/photos/${id}/happy.jpg`, points] as const);
