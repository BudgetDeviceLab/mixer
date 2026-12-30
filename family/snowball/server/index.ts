import path from 'node:path';
import { launch } from '@codemixer/networking/host/launch';
import { loadCredentials } from '@codemixer/networking/host/tls';
import { createApp } from './app.ts';
import { env } from './env.ts';

const app = await createApp({
  pages: env.production ? 'built' : 'dev',
  publicUrl: env.publicUrl,
  peopleFile: path.resolve(import.meta.dirname, '../data/players.json'),
  bots: env.bots,
  round: { pointsToWin: env.pointsToWin, startingPoints: env.startingPoints },
  tls: env.https && loadCredentials(env.https, env.publicUrl?.hostname),
});

const notes: string[] = [];
if (app.people.size > 0) {
  notes.push(`Remembering ${app.people.size} player(s), ${app.people.withPhotos} with photos, from data/players.json`);
}
await launch({ title: '🎄 Christmas Snowball Showdown', app, settings: env, notes });
