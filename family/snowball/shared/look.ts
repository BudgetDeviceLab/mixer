/** What a player looks like: costume, colour and face photographs. */
import { PLAYER_COLORS } from './config.ts';

export const COSTUMES = ['santa', 'elf', 'snowman', 'reindeer', 'gingerbread', 'pajamas'] as const;
export type Costume = (typeof COSTUMES)[number];

export interface Look {
  costume: Costume;
  /** Main or accent colour as 0xRRGGBB, one of PLAYER_COLORS. */
  color: number;
}

export function parseLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { costume, color } = raw as Record<string, unknown>;
  if (!COSTUMES.includes(costume as Costume) || !PLAYER_COLORS.includes(color as number)) return null;
  return { costume: costume as Costume, color: color as number };
}

export const EXPRESSIONS = ['happy', 'angry', 'shocked'] as const;
export type Expression = (typeof EXPRESSIONS)[number];

export const PHOTO = {
  /** Photos are square, this many pixels on each side. */
  size: 256,
  maxBytes: 60 * 1024,
  quality: 0.86,
  /** The visible oval, as a share of the photo's width and height. */
  ovalX: 0.4,
  ovalY: 0.48,
};

/** Address of one of a player's photos. `id` comes from PlayerInfo.photos. */
export const photoPath = (id: string, expression: Expression) => `/photos/${id}/${expression}.jpg`;
