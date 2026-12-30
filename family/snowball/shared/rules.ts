/**
 * The sets of rules people can choose between. Each one only says how scoring and
 * winning work; moving and throwing are the same in all of them. The numbers are
 * in ROUND and SCORE in config.ts. What the settings mean is up to Game
 * (server/game.ts).
 */
import { ROUND, SCORE } from './config.ts';

export const RULE_SET_IDS = ['default', 'advanced'] as const;
export type RuleSetId = (typeof RULE_SET_IDS)[number];

export interface Rules {
  id: RuleSetId;
  name: string;
  /** For people deciding which to play. */
  summary: string;
  /** A few words to remind everyone. */
  goal: string;
  startingPoints: number;
  /** Points for hitting someone. */
  forHitting: number;
  /** Points for being hit. */
  forBeingHit: number;
  /** Reaching this many points wins, unless null. */
  pointsToWin: number | null;
  /** Running out of points knocks you out, and the last one standing wins. */
  knockout: boolean;
  /** How long a win is celebrated before a new game can start. */
  playAgainAfterMs: number;
}

/** Every set of rules, with any settings that differ from the usual. */
export function ruleSets(settings: Partial<typeof ROUND> = {}): Record<RuleSetId, Rules> {
  const { pointsToWin, startingPoints, playAgainAfterMs } = { ...ROUND, ...settings };
  return {
    default: {
      id: 'default',
      name: 'Default Rules',
      summary: `Score a point for every hit. The first to ${pointsToWin} wins!`,
      goal: `First to ${pointsToWin} wins`,
      startingPoints: 0,
      forHitting: SCORE.hit,
      forBeingHit: 0,
      pointsToWin,
      knockout: false,
      playAgainAfterMs,
    },
    advanced: {
      id: 'advanced',
      name: 'Advanced Rules',
      summary: `Start with ${startingPoints} points and lose one each time you're hit. The last one standing wins!`,
      goal: 'Last one standing wins',
      startingPoints,
      forHitting: 0,
      forBeingHit: -SCORE.hit,
      pointsToWin: null,
      knockout: true,
      playAgainAfterMs,
    },
  };
}

/** Checks an id from a browser. */
export const parseRuleSetId = (raw: unknown): RuleSetId | undefined => RULE_SET_IDS.find((id) => id === raw);
