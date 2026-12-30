/** Serves a game's web pages: through Vite in development, from a build otherwise. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Server as HttpServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express, { type Express } from 'express';

/** File names by address, such as { '/': 'index.html', '/host': 'host.html' }. */
export type Pages = Record<string, string>;

export function serveBuiltPages(app: Express, dist: string, pages: Pages): void {
  // Built file names contain a hash of their contents, so cache them forever.
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist, { index: false }));
  for (const [route, file] of Object.entries(pages)) {
    app.get(route, async (_req, res) => {
      const html = await readFile(path.join(dist, file), 'utf8');
      // Lets a page that has been open for a while notice it is out of date.
      const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
      // Not merely 'no-cache': phones ignore that when reopening an old tab.
      res.set('Cache-Control', 'no-store').type('html');
      res.send(html.replace('<head>', `<head>\n    <meta name="version" content="${version}" />`));
    });
  }
}

interface DevOptions {
  app: Express;
  http: HttpServer;
  /** The host name in PUBLIC_URL, if there is one. */
  publicHost: string | undefined;
  /** The game's vite.config.ts. */
  configFile: string;
  /** Folder holding the unbuilt pages. */
  source: string;
  pages: Pages;
}

/** Returns a function that shuts Vite down. */
export async function serveDevPages(
  { app, http, publicHost, configFile, source, pages }: DevOptions,
): Promise<() => Promise<void>> {
  const { createServer } = await import('vite');
  const vite = await createServer({
    configFile,
    // The default loader writes a temporary file, which `node --watch` takes for
    // a code change, restarting the server forever.
    configLoader: 'native',
    appType: 'custom',
    server: {
      middlewareMode: true,
      hmr: { server: http },
      // Vite rejects unfamiliar host names; allow the ones phones might use.
      allowedHosts: ['.local', os.hostname(), ...(publicHost ? [publicHost] : [])],
    },
  });
  app.use(vite.middlewares);
  for (const [route, file] of Object.entries(pages)) {
    app.get(route, async (req, res) => {
      const html = await readFile(path.join(source, file), 'utf8');
      res.type('html').send(await vite.transformIndexHtml(req.originalUrl, html));
    });
  }
  return () => vite.close();
}
