import assert from 'node:assert/strict';
import { createServer, type AddressInfo } from 'node:net';
import { test } from 'node:test';
import { isPortFree } from '../host/ports.ts';

test('a port used only over IPv4 or only over IPv6 counts as taken', async () => {
  for (const options of [{ host: '0.0.0.0' }, { host: '::', ipv6Only: true }]) {
    const other = createServer();
    await new Promise<void>((resolve) => other.listen({ port: 0, ...options }, resolve));
    const { port } = other.address() as AddressInfo;
    assert.equal(await isPortFree(port), false, options.host);
    await new Promise((resolve) => other.close(resolve));
    assert.equal(await isPortFree(port), true);
  }
});
