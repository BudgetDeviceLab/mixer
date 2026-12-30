/** Assembles the snowball fight: the shared networking, the game and its loop. */
import path from 'node:path';
import { createHost } from '@codemixer/networking/host/host';
import { startLoop } from '@codemixer/networking/host/loop';
import { serveBuiltPages, serveDevPages } from '@codemixer/networking/host/pages';
import type { Credentials } from '@codemixer/networking/host/tls';
import { NET, type ROUND } from '../shared/config.ts';
import type { ClientToServer, ServerToClient } from '../shared/protocol.ts';
import { BotManager } from './bots/bots.ts';
import { Game } from './game.ts';
import { People } from './people.ts';
import { broadcaster, broadcastSnapshot, handleSockets } from './sockets.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGES = { '/': 'index.html', '/host': 'host.html' };

export interface AppOptions {
  /** 'none' runs just the game, for tests. */
  pages: 'dev' | 'built' | 'none';
  publicUrl?: URL | null;
  /** Folder holding the built pages. */
  dist?: string;
  /** Where to remember players' names and faces. Null forgets them on stopping. */
  peopleFile?: string | null;
  bots?: number;
  /** Changes to how games are won. */
  round?: Partial<typeof ROUND>;
  /** Serve over HTTPS with these instead of plain HTTP. */
  tls?: Credentials | null;
}

export async function createApp({
  pages, publicUrl = null, dist = 'dist', peopleFile = null, bots: botCount = 0, round,
  tls = null,
}: AppOptions) {
  const { app, http, io, joinUrl, joinInfo } = createHost<ClientToServer, ServerToClient>({
    publicUrl,
    tls,
    // Room for three photos.
    maxMessageBytes: 256 * 1024,
  });

  const game = new Game(broadcaster(io), { round });
  const bots = new BotManager(game);
  const people = new People(peopleFile);
  people.serve(app);
  for (let i = 0; i < botCount; i++) bots.add();

  const loop = startLoop({
    tickRate: NET.tickRate,
    snapshotRate: NET.snapshotRate,
    tick() {
      bots.update();
      game.tick();
    },
    broadcast: () => broadcastSnapshot(io, game),
  });

  handleSockets({ io, game, bots, people, joinInfo, tickRate: loop.measuredRate });

  let closePages = async () => {};
  if (pages === 'dev') {
    closePages = await serveDevPages({
      app,
      http,
      publicHost: publicUrl?.hostname,
      configFile: path.join(ROOT, 'vite.config.ts'),
      source: path.join(ROOT, 'client'),
      pages: PAGES,
    });
  }
  if (pages === 'built') serveBuiltPages(app, path.resolve(ROOT, dist), PAGES);

  return {
    http,
    game,
    bots,
    people,
    joinUrl,
    async close() {
      loop.stop();
      await io.close();
      await closePages();
      await people.saved();
    },
  };
}
