/**
 * Publishes the shared folder and the games as git repositories for the server to offer.
 * Each run adds one commit, holding what has changed since the last one.
 *
 *     node tools/publish.mjs ["What's new, in plain words"] [--uncommitted] [--to <folder>]
 *
 * Only committed files are published, so that we can always tell what customers have.
 * --uncommitted publishes the working files as they are, for trying things out.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { uncommitted: { type: 'boolean' }, to: { type: 'string' } },
});
const message = positionals[0] ?? 'Update from Code Mixer';
const originals = path.resolve(root, values.to ?? 'server/data/repositories/originals');

/** What goes into each repository: a folder here, and where it goes there. */
const REPOSITORIES = {
  codemixer: {
    parts: [
      { from: 'workspace', to: '.' },
      { from: 'networking', to: 'networking' },
      { from: 'tsconfig.base.json', to: 'tsconfig.base.json' },
      { from: '.nvmrc', to: '.nvmrc' },
    ],
  },
  snowball: {
    parts: [{ from: 'family/snowball', to: '.' }],
    // Our own working notes.
    without: ['PLAN.md', 'GAME_SPEC.md'],
  },
};

const git = (cwd, ...args) => execFileSync(
  'git',
  ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', '-c', 'user.name=Code Mixer', '-c', 'user.email=noreply@codemixer.invalid', '-c', 'commit.gpgsign=false', ...args],
  { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
).trim();

/** Files under `from` that belong to the project, relative to the top folder. */
const projectFiles = (from) => git(root, 'ls-files', '-z', ...(values.uncommitted ? ['-co', '--exclude-standard'] : []), '--', from)
  .split('\0').filter((file) => file && existsSync(path.join(root, file)));

if (!values.uncommitted) {
  const sources = Object.values(REPOSITORIES).flatMap((r) => r.parts.map((p) => p.from));
  const changes = git(root, 'status', '--porcelain', '--', ...sources);
  if (changes) {
    console.error(`These aren't committed yet. Commit them, or use --uncommitted to try them out:\n${changes}`);
    process.exit(1);
  }
}

mkdirSync(originals, { recursive: true });
for (const [name, { parts, without = [] }] of Object.entries(REPOSITORIES)) {
  const bare = path.join(originals, `${name}.git`);
  if (!existsSync(bare)) git(originals, 'init', '--quiet', '--bare', '--initial-branch=main', bare);

  const work = mkdtempSync(path.join(os.tmpdir(), 'codemixer-publish-'));
  try {
    git(work, 'clone', '--quiet', bare, '.');
    // Start from nothing, so that files deleted here disappear there too.
    for (const entry of readdirSync(work)) if (entry !== '.git') rmSync(path.join(work, entry), { recursive: true });
    for (const { from, to } of parts) {
      for (const file of projectFiles(from)) {
        const inside = path.posix.relative(from, file);
        if (without.includes(inside)) continue;
        cpSync(path.join(root, file), path.join(work, to, inside));
      }
    }
    git(work, 'add', '--all');
    if (git(work, 'status', '--porcelain') === '') {
      console.log(`${name}: nothing new`);
      continue;
    }
    git(work, 'commit', '--quiet', '--message', message);
    git(work, 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
    console.log(`${name}: published ${git(work, 'rev-parse', '--short', 'HEAD')}, ${git(work, 'ls-files').split('\n').length} files`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
