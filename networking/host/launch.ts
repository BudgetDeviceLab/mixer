/** Starts a game from the command line: finds a port, says where to go, stops cleanly. */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { hostProblem, lanAddresses } from './addresses.ts';
import { isPortFree } from './ports.ts';
import type { NetworkSettings } from './settings.ts';

interface Options {
  /** Shown at the top, such as "🎄 Christmas Snowball Showdown". */
  title: string;
  app: { http: Server; joinUrl: () => string; close: () => Promise<void> };
  settings: NetworkSettings;
  /** Anything else worth knowing on starting. */
  notes?: string[];
}

export async function launch({ title, app, settings, notes = [] }: Options): Promise<void> {
  const wanted = await choosePort(settings);
  // With no host given, this listens on every network interface.
  await new Promise<void>((resolve, reject) => {
    app.http.once('error', reject);
    app.http.listen(wanted, resolve);
  });
  const { port } = app.http.address() as AddressInfo;
  const others = lanAddresses().slice(1);

  // A certificate only covers its own domain, so with HTTPS even the television
  // should use the public address. It is still recognised as this computer.
  const tvUrl = settings.https ? app.joinUrl() : `http://localhost:${port}`;

  console.log(`
  ${title} (${settings.production ? 'production' : 'development'})

  Television:  ${tvUrl}/host
  Phones:      ${app.joinUrl()}${settings.publicUrl ? '' : '   (set PUBLIC_URL to override)'}`);
  if (!settings.portIsExplicit && port !== settings.port) {
    console.log(`\n  Port ${settings.port} was busy, so this is running on ${port}.`);
  }
  if (!settings.publicUrl && !settings.https && others.length > 0) {
    console.log(`\n  If phones can't connect, also try: ${others.map((a) => `http://${a}:${port}`).join(', ')}`);
  }
  for (const note of notes) console.log(`\n  ${note}`);
  if (settings.publicUrl) {
    const problem = await hostProblem(settings.publicUrl.hostname);
    if (problem) console.log(`\n  ⚠️  ${problem}.`);
  }
  console.log();

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().finally(() => process.exit(0));
      // Don't let a lingering connection hold up a restart.
      setTimeout(() => process.exit(0), 500).unref();
    });
  }
}

/** The wanted port, or if it's taken and we're allowed to, the next free one. */
async function choosePort({ port: first, portIsExplicit }: NetworkSettings): Promise<number> {
  const attempts = portIsExplicit ? 1 : 20;
  for (let port = first; port < first + attempts; port++) {
    if (await isPortFree(port)) return port;
  }
  console.error(`Port ${first} is already in use. Set PORT to a free port and try again.`);
  process.exit(1);
}
