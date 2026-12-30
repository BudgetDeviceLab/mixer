/**
 * Gameplay constants shared by the server and every client.
 *
 * This is the place to tune how the game feels. Units are metres, seconds and
 * radians unless a name says otherwise. Client-only visual settings live in
 * client/src/render/quality.ts.
 */

const degrees = (d: number) => (d * Math.PI) / 180;

export const ARENA = {
  /** Side length of the square play area. Village positions scale with it. */
  size: 50,
  /** Height of the snow wall around the edge. */
  wallHeight: 1.3,
};

export const NET = {
  /** Fixed simulation rate. Clients also produce exactly this many inputs/sec. */
  tickRate: 30,
  /** State broadcasts per second. */
  snapshotRate: 20,
  /** How far in the past other players are drawn, to smooth over Wi-Fi jitter. */
  interpolationDelayMs: 120,
  /** If snapshots stop arriving, keep players moving for at most this long. */
  maxExtrapolationMs: 120,
  /** Upper bound on lag compensation when judging whether a snowball hit. */
  maxRewindMs: 350,
  /** A client may briefly send inputs faster than real time, up to this many. */
  inputBurst: 12,
};

/** Seconds per simulation step. */
export const DT = 1 / NET.tickRate;

export const PLAYER = {
  maxPlayers: 20,
  radius: 0.45,
  /** Players are nudged apart to this distance, so nobody fills your view. */
  personalSpace: 1.35,
  height: 1.95,
  eyeHeight: 1.45,
  maxSpeed: 5,
  /** Acceleration toward the requested velocity, in m/s². */
  acceleration: 28,
  maxPitch: degrees(65),
  nameMaxLength: 14,
  /** New arrivals cannot be hit for this long. */
  spawnProtectionMs: 2500,
};

export const SNOWBALL = {
  speed: 24,
  gravity: 9.8,
  radius: 0.15,
  lifetime: 4,
  cooldown: 0.7,
  /**
   * Snowballs leave slightly above the line of sight so they cross the reticle
   * again around 10 m out. Without this, beginners who aim straight at someone
   * always fall short.
   */
  lift: degrees(5),
  /** Extra radius around players when checking hits. Bigger is more forgiving. */
  hitForgiveness: 0.2,
};

export const SCORE = {
  /** What one hit is worth: gained in the Default Rules, lost in the Advanced. */
  hit: 1,
};

/** How games are won. The rules that use these are in rules.ts. */
export const ROUND = {
  /** Default Rules: the first to this many wins. POINTS_TO_WIN in .env overrides it. */
  pointsToWin: 100,
  /** Advanced Rules: what everyone starts with. STARTING_POINTS in .env overrides it. */
  startingPoints: 100,
  /** Advanced Rules: after this long away, someone no longer counts as standing. */
  awaySeconds: 30,
  /** How long everyone admires the trophy before anyone can start a new game. */
  playAgainAfterMs: 20_000,
};

export const BOTS = {
  names: [
    'Jingles', 'Frosty', 'Tinsel', 'Nutmeg', 'Figgy', 'Sprout', 'Eggnog', 'Mistletoe',
    'Pudding', 'Blitzen', 'Cocoa', 'Marzipan', 'Snowflake', 'Crumpet', 'Holly', 'Noel',
  ],
  /** How far away a bot will notice and throw at someone. */
  sightRange: 15,
  /** Standard deviation of aiming error. 3° is a sharpshooter, 11° misses most. */
  aimError: degrees(9),
  turnSpeed: degrees(200),
  /** Seconds between throws, chosen at random from this range. */
  throwInterval: [1.8, 4.5] as const,
  /** Fraction of full speed bots run at. */
  pace: 0.75,
};

/** Coat colours, handed out in order so neighbours on the leaderboard differ. */
export const PLAYER_COLORS = [
  0xe23b3b, 0x2fa84f, 0x3f7fe0, 0xf2a52c, 0x9a55d6, 0x1fb5b0, 0xe85a9b, 0x8bc34a,
  0xff7043, 0x5c6bc0, 0xd4b106, 0x00a3d9, 0xb5472f, 0x6d9c2e, 0xc2369a, 0x4a7a8c,
];
