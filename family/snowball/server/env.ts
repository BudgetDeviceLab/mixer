/** Reads configuration from the environment (see .env.example). */
import { parseArgs } from 'node:util';
import { integer, networkSettings } from '@codemixer/networking/host/settings';
import { ROUND } from '../shared/config.ts';

// The npm scripts use these options because setting a variable in front of a
// command, as in `BOTS=6 node ...`, doesn't work in the Windows shell.
const { values: options } = parseArgs({
  options: { production: { type: 'boolean' }, bots: { type: 'string' } },
});
// Express looks at NODE_ENV as well.
if (options.production) process.env.NODE_ENV = 'production';
if (options.bots !== undefined) process.env.BOTS = options.bots;

export const env = {
  ...networkSettings(),
  bots: integer('BOTS', 0, 0, 16),
  pointsToWin: integer('POINTS_TO_WIN', ROUND.pointsToWin, 1, 10_000),
  startingPoints: integer('STARTING_POINTS', ROUND.startingPoints, 1, 10_000),
};
