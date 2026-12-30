import { createServer } from 'node:net';

/**
 * True if nothing else is using a port. IPv4 and IPv6 are checked separately:
 * macOS lets us share a port with a program that only uses IPv4, and then phones
 * would silently reach that program instead of the game.
 */
export async function isPortFree(port: number): Promise<boolean> {
  for (const options of [{ host: '0.0.0.0' }, { host: '::', ipv6Only: true }]) {
    const busy = await new Promise<boolean>((resolve) => {
      const probe = createServer();
      // Any other error means this kind of address isn't available here at all.
      probe.once('error', (e: NodeJS.ErrnoException) => resolve(e.code === 'EADDRINUSE'));
      probe.listen({ port, ...options }, () => probe.close(() => resolve(false)));
    });
    if (busy) return false;
  }
  return true;
}
