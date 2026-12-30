import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { get } from 'node:https';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';
import { createHost } from '../host/host.ts';
import { loadCredentials } from '../host/tls.ts';

let dir: string;
const file = (name: string) => path.join(dir, name);
const openssl = (...args: string[]) => execFileSync('openssl', args, { stdio: 'pipe' });

before(() => {
  // A throwaway self-signed certificate, never written inside the project.
  dir = mkdtempSync(path.join(os.tmpdir(), 'codemixer-tls-'));
  openssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=*.example.test',
    '-addext', 'subjectAltName=DNS:*.example.test', '-keyout', file('key.pem'), '-out', file('cert.pem'));
  openssl('rsa', '-aes256', '-passout', 'pass:Test.1234%', '-in', file('key.pem'), '-out', file('locked.pem'));
  openssl('genrsa', '-out', file('other.pem'), '2048');
});
after(() => rmSync(dir, { recursive: true, force: true }));

const paths = (key = 'key.pem') => ({ certPath: file('cert.pem'), keyPath: file(key) });

test('serves pages and sockets over HTTPS', async () => {
  const tls = loadCredentials(paths(), 'snowball.example.test');
  const app = createHost({ tls, publicUrl: new URL('https://snowball.example.test:3443') });
  await new Promise<void>((resolve) => app.http.listen(0, resolve));
  const { port } = app.http.address() as AddressInfo;
  const status = await new Promise((resolve, reject) => {
    get({ port, host: '127.0.0.1', rejectUnauthorized: false }, (r) => resolve(r.statusCode)).on('error', reject);
  });
  assert.equal(status, 404, 'answers, though this test has no pages');

  const socket = io(`https://127.0.0.1:${port}`, { transports: ['websocket'], rejectUnauthorized: false });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  assert.equal(app.joinUrl(), 'https://snowball.example.test:3443');
  socket.disconnect();
  await app.io.close();
});

test('opens password-protected keys', () => {
  assert.ok(loadCredentials({ ...paths('locked.pem'), passphrase: 'Test.1234%' }, 'a.example.test'));
  assert.throws(() => loadCredentials(paths('locked.pem'), 'a.example.test'), /SSL_KEY_PASSPHRASE/);
});

test('explains common mistakes', () => {
  assert.throws(() => loadCredentials(paths('other.pem'), 'a.example.test'), /not the private key/);
  assert.throws(() => loadCredentials(paths('missing.pem'), 'a.example.test'), /Couldn't read SSL_KEY_PATH/);
  assert.throws(() => loadCredentials(paths(), 'elsewhere.test'), /doesn't include elsewhere.test/);
  assert.throws(() => loadCredentials(paths(), undefined), /PUBLIC_URL/);
});
