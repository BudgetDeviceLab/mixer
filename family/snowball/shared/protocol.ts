/** Messages exchanged over Socket.IO. */
import type { CommonToBrowser, CommonToHost } from '@codemixer/networking/shared/messages';
import type { Expression, Look } from './look.ts';
import type { Vec3 } from './math.ts';
import type { Rules, RuleSetId } from './rules.ts';

export type PlayerId = number;

/** Slow-changing player details, sent when someone joins or changes. */
export interface PlayerInfo extends Look {
  id: PlayerId;
  name: string;
  isBot: boolean;
  /** Which cartoon face to use when there are no photos. */
  face: number;
  /** Where to find their photos (see photoPath), or null for a cartoon face. */
  photos: string | null;
  score: number;
  /** Knocked out, and watching until the next game. */
  out: boolean;
}

/**
 * One player's fast-changing state, packed as an array to keep snapshots small:
 * [id, x, z, vx, vz, yaw, pitch, lastInputSeq, isProtected]
 */
export type PlayerState = [
  id: PlayerId,
  x: number,
  z: number,
  vx: number,
  vz: number,
  yaw: number,
  pitch: number,
  lastInputSeq: number,
  isProtected: 0 | 1,
];

export interface Snapshot {
  /** Server time in ms. */
  t: number;
  players: PlayerState[];
}

/** [seq, moveX, moveZ, yaw, pitch, fire, viewTime]. See PlayerInput. */
export type InputMessage = [
  seq: number,
  moveX: number,
  moveZ: number,
  yaw: number,
  pitch: number,
  fire: 0 | 1,
  viewTime: number,
];

export interface ThrowEvent {
  /** Snowball id. */
  id: number;
  owner: PlayerId;
  /** Input that caused it, so the thrower can match it to its predicted ball. */
  seq: number;
  t: number;
  origin: Vec3;
  velocity: Vec3;
}

export interface ImpactEvent {
  /** Snowball id. */
  id: number;
  owner: PlayerId;
  seq: number;
  t: number;
  point: Vec3;
  /** Set when the snowball hit a player. */
  hit?: {
    target: PlayerId;
    /** Throw distance in metres. */
    distance: number;
    /** Thrower's new score. */
    score: number;
    /** New score of whoever was hit. */
    targetScore: number;
    /** That knocked them out. */
    out: boolean;
  };
}

/** Which rules are being played, and what else there is to choose. */
export interface RuleChoice {
  choices: Rules[];
  current: RuleSetId;
  /** The choice has been made: others are playing, or you're coming back to your game. */
  settled: boolean;
}

/** Someone's final result. People who did equally well share a place. */
export type Standing = PlayerInfo & { place: number };

/** Someone has won. Nobody can move or throw until a new game starts. */
export interface Victory {
  /** Server time of the win. */
  t: number;
  /** Final results, best first, so the winner is the first one. */
  standings: Standing[];
  /** How long until anyone may start a new game, in ms. */
  playAgainInMs: number;
}

export interface JoinRequest {
  /** Secret random id kept by the browser so a player can come back. */
  sessionId: string;
  name: string;
  /** Left out to keep the current look, or be given one. */
  look?: Look;
  /** JPEGs by expression, null for a cartoon face, or left out to keep them. */
  photos?: Record<Expression, ArrayBuffer> | null;
}

/** What the server remembers about someone who has been here before. */
export interface Profile {
  name: string;
  look: Look | null;
  photos: string | null;
}

export type JoinResponse =
  | {
      ok: true;
      you: PlayerId;
      spawn: { x: number; z: number; yaw: number };
      roster: PlayerInfo[];
      t: number;
      rules: Rules;
      /** Set when joining while a win is being celebrated. */
      victory: Victory | null;
    }
  | { ok: false; error: string };

export interface HostInfo {
  /** Only the machine running the server may add bots, start over, etc. */
  canControl: boolean;
  joinUrl: string;
  /** QR code for joinUrl as SVG markup. */
  qrSvg: string;
  roster: PlayerInfo[];
  t: number;
  rules: Rules;
  victory: Victory | null;
}

export type HostCommand = 'addBot' | 'removeBot' | 'removeAllBots';

export interface PongInfo {
  /** Measured simulation ticks per second. */
  tickRate: number;
  projectiles: number;
}

export interface ClientToServer extends CommonToHost {
  join: (req: JoinRequest, reply: (res: JoinResponse) => void) => void;
  /** Like join, but only remembers the details for later. */
  save: (req: JoinRequest) => void;
  /** Looks up a returning player without joining. */
  recall: (sessionId: string, reply: (profile: Profile | null) => void) => void;
  /**
   * Sent on the way in, before any training. The first to say so picks the rules
   * for everyone; after that it changes nothing.
   */
  chooseRules: (rules: RuleSetId) => void;
  /** Starts a new game after a win. Any player may, once the wait is over. */
  playAgain: (rules: RuleSetId) => void;
  input: (msg: InputMessage) => void;
  watch: (reply: (info: HostInfo) => void) => void;
  host: (command: HostCommand) => void;
  /** Starts a new game at any time. Only for the host. */
  startOver: (rules: RuleSetId) => void;
  latency: (reply: (info: PongInfo) => void) => void;
}

export interface ServerToClient extends CommonToBrowser {
  snapshot: (s: Snapshot) => void;
  /** A player joined, or their details changed. */
  player: (info: PlayerInfo) => void;
  left: (id: PlayerId) => void;
  throw: (e: ThrowEvent) => void;
  impact: (e: ImpactEvent) => void;
  victory: (v: Victory) => void;
  /** Everyone starts again with these rules, and any celebration is over. */
  newGame: (rules: Rules) => void;
  /** Sent to every page on connecting, and whenever it may have changed. */
  rules: (choice: RuleChoice) => void;
}
