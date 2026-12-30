/**
 * What the game remembers about each phone between visits: name, costume and
 * face photos. It is all kept in one JSON file on this laptop, so that nobody
 * has to pull their faces again after a restart. Delete the file to forget
 * everyone.
 */
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Express } from 'express';
import { EXPRESSIONS, parseLook, type Expression, type Look } from '../shared/look.ts';
import { cleanName } from './names.ts';
import { parsePhotos, type Photos } from './photos.ts';

export interface Person {
  name: string;
  look: Look | null;
  photos: Photos | null;
  /** Where browsers find the photos. Changes whenever they do. */
  photosId: string | null;
  lastSeen: number;
}

/** Anything left out stays as it was. Null photos means a cartoon face. */
export type Changes = { name: string; look?: Look; photos?: Photos | null };

/** Plenty for a party, but an end to it if something goes wrong. */
const MAX_PEOPLE = 200;

export class People {
  /** By session id, which only that person's browser knows. */
  private readonly people = new Map<string, Person>();
  private readonly file: string | null;
  private unsaved = false;
  private saving: Promise<void> = Promise.resolve();

  /** With no file, everything is forgotten when the server stops. */
  constructor(file: string | null) {
    this.file = file;
    if (file) this.load(file);
  }

  get(sessionId: string): Person | undefined {
    return this.people.get(sessionId);
  }

  get size(): number {
    return this.people.size;
  }

  get withPhotos(): number {
    return [...this.people.values()].filter((p) => p.photos).length;
  }

  remember(sessionId: string, { name, look, photos }: Changes): Person {
    const before = this.people.get(sessionId);
    const person: Person = {
      name,
      look: look ?? before?.look ?? null,
      photos: photos === undefined ? (before?.photos ?? null) : photos,
      photosId: photos === undefined ? (before?.photosId ?? null) : photosId(sessionId, photos),
      lastSeen: Date.now(),
    };
    this.people.set(sessionId, person);
    const same = before?.name === person.name && before.photosId === person.photosId &&
      before.look?.costume === person.look?.costume && before.look?.color === person.look?.color;
    if (!same) {
      this.dropOldest();
      this.save();
    }
    return person;
  }

  serve(app: Express): void {
    app.get('/photos/:id/:file', (req, res) => {
      const expression = EXPRESSIONS.find((e) => req.params.file === `${e}.jpg`);
      const owner = [...this.people.values()].find((p) => p.photosId === req.params.id);
      const photo = expression && owner?.photos?.[expression];
      if (!photo) return void res.sendStatus(404);
      res.set({
        'Content-Type': 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        // Keep other people's faces out of phones' disk caches.
        'Cache-Control': 'no-store',
      });
      res.send(photo);
    });
  }

  /** Resolves once everything so far is safely in the file. */
  saved(): Promise<void> {
    return this.saving;
  }

  private dropOldest(): void {
    if (this.people.size <= MAX_PEOPLE) return;
    const [oldest] = [...this.people].sort(([, a], [, b]) => a.lastSeen - b.lastSeen);
    this.people.delete(oldest![0]);
  }

  private save(): void {
    const { file } = this;
    if (!file) return;
    this.unsaved = true;
    this.saving = this.saving.then(async () => {
      if (!this.unsaved) return; // An earlier turn already included this change.
      this.unsaved = false;
      const people = Object.fromEntries(
        [...this.people].map(([id, { name, look, photos, lastSeen }]) => {
          const faces = photos && Object.fromEntries(EXPRESSIONS.map((e) => [e, photos[e].toString('base64')]));
          return [id, { name, look, photos: faces, lastSeen }];
        }),
      );
      try {
        await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
        // Written beside and then swapped in, so a crash can't leave half a file.
        await writeFile(`${file}.new`, JSON.stringify({ people }), { mode: 0o600 });
        await rename(`${file}.new`, file);
      } catch (error) {
        console.error(`  ⚠️  Couldn't save players to ${file}: ${(error as Error).message}`);
      }
    });
  }

  private load(file: string): void {
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      return; // Nobody has played yet.
    }
    try {
      const { people } = JSON.parse(text) as { people: Record<string, Record<string, unknown>> };
      for (const [id, raw] of Object.entries(people)) {
        const name = cleanName(raw.name);
        if (!name) continue;
        const photos = raw.photos ? parsePhotos(decode(raw.photos as Record<Expression, unknown>)) : null;
        this.people.set(id, {
          name,
          look: parseLook(raw.look),
          photos,
          photosId: photosId(id, photos),
          lastSeen: Number(raw.lastSeen) || 0,
        });
      }
    } catch (error) {
      // Keep it: it may be possible to rescue the faces by hand.
      renameSync(file, `${file}.damaged`);
      console.error(`  ⚠️  ${file} is damaged (${(error as Error).message}). Moved it aside and started afresh.`);
    }
  }
}

const decode = (photos: Record<Expression, unknown>) =>
  Object.fromEntries(EXPRESSIONS.map((e) => [e, Buffer.from(String(photos[e]), 'base64')]));

/**
 * The same photos from the same person always get the same id, so reconnecting
 * doesn't make everyone download them again.
 */
function photosId(sessionId: string, photos: Photos | null): string | null {
  if (!photos) return null;
  const hash = createHash('sha256').update(sessionId);
  for (const e of EXPRESSIONS) hash.update(photos[e]);
  return hash.digest('hex').slice(0, 32);
}
