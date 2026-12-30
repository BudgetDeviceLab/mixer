/** Starts the server the way a person does, with npm. */
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io } from 'socket.io-client';
import type { Snapshot } from '../shared/protocol.ts';

const windows = process.platform === 'win32';

/** Stops npm and everything it started. */
function stop(child: ChildProcess): void {
  if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
  else process.kill(-child.pid!, 'SIGTERM');
}

// The demo is `npm run dev` with bots, so this covers both.
test('npm run demo starts once, stays up and has six bots', async () => {
  const child = spawn('npm run demo', {
    shell: true, // On Windows npm is a script, which only a shell can start.
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: '0', PUBLIC_URL: '', HTTPS_ENABLED: 'false', BOTS: '0' },
    detached: !windows, // Its own process group, so that all of it can be stopped.
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const starts = () => output.split('Television:').length - 1;
  try {
    for (let i = 0; i < 200 && starts() === 0; i++) await sleep(50);
    const url = /http:\/\/localhost:\d+/.exec(output)![0];
    // Loading code makes Vite write to its cache, which must not count as a change.
    for (const page of ['/', '/host', '/src/player/main.ts', '/src/host/main.ts']) {
      assert.equal((await fetch(url + page)).status, 200, page);
    }
    const tv = io(url, { transports: ['websocket'], reconnection: false });
    try {
      const signal = AbortSignal.timeout(5000);
      const { players } = await new Promise<Snapshot>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('No news from the game')));
        tv.once('snapshot', resolve);
        tv.emit('watch', () => {});
      });
      assert.equal(players.length, 6);
    } finally {
      tv.disconnect();
    }
    await sleep(2500);
    assert.equal(starts(), 1, output);
  } finally {
    stop(child);
  }
});
