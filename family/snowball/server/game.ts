/**
 * The authoritative game. Knows nothing about sockets: callers feed it joins and
 * inputs, call tick() at a fixed rate, and receive events through GameEvents.
 */
import { ARENA, DT, NET, PLAYER, PLAYER_COLORS, ROUND, SNOWBALL } from '../shared/config.ts';
import { isFree, resolveCircle } from '../shared/colliders.ts';
import { COSTUMES, type Costume, type Look } from '../shared/look.ts';
import { clamp, lerp, round, yawToward, type Vec3 } from '../shared/math.ts';
import { ruleSets, type Rules, type RuleSetId } from '../shared/rules.ts';
import {
  launchSnowball,
  snowballAt,
  stepPlayer,
  sweepPlayer,
  sweepWorld,
  type Launch,
  type PlayerBody,
  type PlayerInput,
} from '../shared/simulation.ts';
import type {
  ImpactEvent, PlayerId, PlayerInfo, Snapshot, Standing, ThrowEvent, Victory,
} from '../shared/protocol.ts';
import { COLLIDERS } from '../shared/world.ts';
import { uniqueName } from './names.ts';

export interface PlayerStats {
  thrown: number;
  hits: number;
  timesHit: number;
  /** Metres. */
  longestHit: number;
  /** Consecutive throws that hit, and the best such run. */
  streak: number;
  bestStreak: number;
  /** Hits landed on each other player, by id. */
  hitsOn: Map<PlayerId, number>;
  secondsPlayed: number;
}

const newStats = (): PlayerStats => ({
  thrown: 0,
  hits: 0,
  timesHit: 0,
  longestHit: 0,
  streak: 0,
  bestStreak: 0,
  hitsOn: new Map(),
  secondsPlayed: 0,
});

export interface Player {
  id: PlayerId;
  name: string;
  isBot: boolean;
  costume: Costume;
  color: number;
  face: number;
  photos: string | null;
  score: number;
  stats: PlayerStats;
  /** Disconnected players keep their score but aren't in the village. */
  active: boolean;
  /** Seconds since they left, counted only while others are playing. */
  awayFor: number;
  /** Server time of being knocked out, or null while still in the fight. */
  outAt: number | null;
  body: PlayerBody;
  queue: PlayerInput[];
  lastSeq: number;
  /** Inputs this player may still have processed; stops sped-up clients. */
  inputCredit: number;
  ticksWithoutInput: number;
  protectedUntil: number;
  /** Recent positions, indexed by tick modulo length, for lag compensation. */
  history: { x: number; z: number }[];
}

interface Snowball {
  id: number;
  owner: PlayerId;
  seq: number;
  launch: Launch;
  age: number;
  /** How far in the past the thrower was seeing everyone else, in ms. */
  rewind: number;
  position: Vec3;
}

export interface GameEvents {
  player(info: PlayerInfo): void;
  left(id: PlayerId): void;
  throw(e: ThrowEvent): void;
  impact(e: ImpactEvent): void;
  victory(v: Victory): void;
  newGame(rules: Rules): void;
}

const TICK_MS = 1000 / NET.tickRate;
const HISTORY_TICKS = Math.ceil(NET.maxRewindMs / TICK_MS) + 2;
const MAX_QUEUE = 45;

export class Game {
  readonly players = new Map<PlayerId, Player>();
  readonly snowballs = new Map<number, Snowball>();
  private readonly events: GameEvents;
  readonly ruleSets: Record<RuleSetId, Rules>;
  /** The rules being played. */
  rules: Rules;
  private readonly random: () => number;
  /** Who won and when, until a new game starts. */
  private won: { by: Player; at: number } | null = null;
  private tickCount = 0;
  private nextPlayerId = 1;
  private nextSnowballId = 1;

  constructor(
    events: GameEvents,
    { round = {}, random = Math.random }: { round?: Partial<typeof ROUND>; random?: () => number } = {},
  ) {
    this.events = events;
    this.ruleSets = ruleSets(round);
    this.rules = this.ruleSets.default;
    this.random = random;
  }

  /** Server time in ms. Advances only with ticks, so it is safe to test with. */
  get time(): number {
    return this.tickCount * TICK_MS;
  }

  get activePlayers(): Player[] {
    return [...this.players.values()].filter((p) => p.active);
  }

  /** Everyone in the village who hasn't been knocked out. */
  get fighters(): Player[] {
    return this.activePlayers.filter((p) => p.outAt === null);
  }

  // -- Joining and leaving --------------------------------------------------

  addPlayer(
    name: string,
    { isBot = false, look, photos = null }: { isBot?: boolean; look?: Look; photos?: string | null } = {},
  ): Player {
    const id = this.nextPlayerId++;
    const player: Player = {
      id,
      name: uniqueName(name, [...this.players.values()].map((p) => p.name)),
      isBot,
      costume: look?.costume ?? COSTUMES[(id - 1) % COSTUMES.length]!,
      color: look?.color ?? PLAYER_COLORS[(id - 1) % PLAYER_COLORS.length]!,
      face: id - 1,
      photos,
      score: this.rules.startingPoints,
      stats: newStats(),
      active: false,
      awayFor: 0,
      outAt: null,
      body: { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, cooldown: 0 },
      queue: [],
      lastSeq: 0,
      inputCredit: 0,
      ticksWithoutInput: 0,
      protectedUntil: 0,
      history: [],
    };
    this.players.set(id, player);
    this.enter(player);
    return player;
  }

  /** Puts a player into the village at a fresh spawn point. */
  enter(player: Player): void {
    const spawn = this.chooseSpawn();
    player.body = { ...spawn, vx: 0, vz: 0, pitch: 0, cooldown: 0 };
    player.queue = [];
    player.lastSeq = 0;
    player.inputCredit = NET.inputBurst;
    player.ticksWithoutInput = 0;
    player.protectedUntil = this.time + PLAYER.spawnProtectionMs;
    player.history = Array.from({ length: HISTORY_TICKS }, () => ({ x: spawn.x, z: spawn.z }));
    player.active = true;
    player.awayFor = 0;
    this.events.player(this.info(player));
  }

  /** Takes a player out of the village but remembers their score. */
  exit(player: Player): void {
    if (!player.active) return;
    player.active = false;
    player.queue = [];
    this.events.left(player.id);
  }

  /** Forgets a player entirely. */
  remove(player: Player): void {
    this.exit(player);
    this.players.delete(player.id);
  }

  rename(player: Player, name: string): void {
    const others = [...this.players.values()].filter((p) => p !== player).map((p) => p.name);
    player.name = uniqueName(name, others);
    if (player.active) this.events.player(this.info(player));
  }

  // -- Winning --------------------------------------------------------------

  /** The win being celebrated, if there is one. */
  get victory(): Victory | null {
    if (!this.won) return null;
    const { by, at } = this.won;
    // Scores can't change during a celebration, so these are the final ones.
    // Among those knocked out, whoever lasted longer did better.
    const compare = (a: Player, b: Player) => b.score - a.score || (b.outAt ?? 0) - (a.outAt ?? 0);
    const others = this.activePlayers.filter((p) => p !== by).sort(compare);
    const standings: Standing[] = [
      { ...this.info(by), place: 1 },
      ...others.map((p) => ({
        ...this.info(p), place: 2 + others.filter((other) => compare(other, p) < 0).length,
      })),
    ];
    return {
      t: at,
      standings,
      playAgainInMs: Math.max(0, at + this.rules.playAgainAfterMs - this.time),
    };
  }

  /** Starts a new game if a win has been celebrated for long enough. */
  playAgain(rules?: RuleSetId): void {
    if (this.victory?.playAgainInMs === 0) this.newGame(rules);
  }

  /** Everyone starts again, with the same rules unless told otherwise. */
  newGame(rules: RuleSetId = this.rules.id): void {
    this.rules = this.ruleSets[rules];
    for (const p of this.players.values()) {
      // Those who weren't in the thick of it get a moment to find their feet.
      if (this.won || p.outAt !== null) p.protectedUntil = this.time + PLAYER.spawnProtectionMs;
      p.score = this.rules.startingPoints;
      p.stats = newStats();
      p.outAt = null;
    }
    this.won = null;
    this.events.newGame(this.rules);
  }

  /** Ends the game once the rules leave only one possible winner. */
  private checkLastStanding(): void {
    const winner = this.rules.knockout && !this.won && this.lastStanding();
    if (winner) this.win(winner);
  }

  private lastStanding(): Player | null {
    const everyone = [...this.players.values()];
    // Being the first to arrive, or having no one left to play with, isn't winning.
    if (!everyone.some((p) => p.outAt !== null)) return null;
    const left = everyone.filter((p) => p.outAt === null);
    // Someone whose phone has gone quiet gets a while to come back.
    const standing = left.filter((p) => p.active || p.awayFor < ROUND.awaySeconds);
    if (standing.length === 1) return standing[0]!;
    // With only bots still fighting, don't keep the people waiting.
    const watching = this.activePlayers.some((p) => !p.isBot);
    if (!watching || standing.some((p) => !p.isBot)) return null;
    return (standing.length > 0 ? standing : left).sort((a, b) => b.score - a.score)[0] ?? null;
  }

  private win(by: Player): void {
    this.won = { by, at: this.time };
    this.snowballs.clear();
    this.events.victory(this.victory!);
  }

  /** Everyone stands still while the winner is celebrated. */
  private holdStill(p: Player): void {
    p.lastSeq = p.queue.at(-1)?.seq ?? p.lastSeq;
    p.queue = [];
    p.body.vx = p.body.vz = p.body.cooldown = 0;
  }

  /** Whether a player has done anything in this game that they'd want to keep. */
  hasBegun(p: Player): boolean {
    return p.score !== this.rules.startingPoints || p.stats.thrown > 0;
  }

  info(p: Player): PlayerInfo {
    const { id, name, isBot, costume, color, face, photos, score } = p;
    return { id, name, isBot, costume, color, face, photos, score, out: p.outAt !== null };
  }

  roster(): PlayerInfo[] {
    return this.activePlayers.map((p) => this.info(p));
  }

  /** Picks an open spot away from other players, looking toward the square. */
  private chooseSpawn(): { x: number; z: number; yaw: number } {
    const reach = ARENA.size / 2 - 2;
    const others = this.fighters;
    let best = { x: 0, z: reach * 0.4 };
    let bestScore = -Infinity;
    for (let i = 0; i < 60; i++) {
      const x = (this.random() * 2 - 1) * reach;
      const z = (this.random() * 2 - 1) * reach;
      if (!isFree(x, z, PLAYER.radius + 0.4, COLLIDERS)) continue;
      const nearest = Math.min(12, ...others.map((p) => Math.hypot(p.body.x - x, p.body.z - z)));
      // Prefer space from opponents, then being near the middle of the action.
      const score = nearest - 0.25 * Math.hypot(x, z);
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
    resolveCircle(best, PLAYER.radius, COLLIDERS);
    return { ...best, yaw: yawToward(-best.x, -best.z) };
  }

  // -- Simulation -----------------------------------------------------------

  queueInput(player: Player, input: PlayerInput): void {
    if (!player.active) return;
    const newest = player.queue.at(-1)?.seq ?? player.lastSeq;
    if (input.seq <= newest) return;
    player.queue.push(input);
    if (player.queue.length > MAX_QUEUE) player.queue.shift();
  }

  tick(): void {
    this.tickCount++;
    const active = this.activePlayers;
    if (this.won) {
      for (const p of active) this.holdStill(p);
      return;
    }
    const fighters = this.fighters;
    for (const p of active) {
      if (p.outAt === null) this.processInputs(p);
      else this.holdStill(p);
    }
    this.separatePlayers(fighters);
    for (const p of fighters) {
      p.stats.secondsPlayed += DT;
      const slot = p.history[this.tickCount % HISTORY_TICKS]!;
      slot.x = p.body.x;
      slot.z = p.body.z;
    }
    for (const ball of [...this.snowballs.values()]) {
      if (this.won) break;
      this.stepSnowball(ball, fighters);
    }
    if (active.length > 0) {
      for (const p of this.players.values()) if (!p.active) p.awayFor += DT;
    }
    this.checkLastStanding();
  }

  private processInputs(p: Player): void {
    // Slightly more than one per tick, so a phone whose clock runs a touch fast
    // doesn't slowly build up a backlog.
    p.inputCredit = Math.min(NET.inputBurst, p.inputCredit + 1.1);

    // Normally take one input per tick, which evens out network jitter. Catch
    // up gradually when a backlog forms.
    const waiting = p.queue.length;
    let take = waiting <= 2 ? 1 : waiting <= 6 ? 2 : 4;
    let processed = 0;
    while (take-- > 0 && p.inputCredit >= 1 && p.queue.length > 0) {
      const input = p.queue.shift()!;
      p.inputCredit -= 1;
      p.lastSeq = input.seq;
      processed++;
      if (stepPlayer(p.body, input, COLLIDERS)) this.throwSnowball(p, input);
    }

    p.ticksWithoutInput = processed > 0 ? 0 : p.ticksWithoutInput + 1;
    if (p.ticksWithoutInput > 6) {
      // Their phone went quiet. Don't let others see them running on the spot.
      p.body.vx = 0;
      p.body.vz = 0;
    }
  }

  /** Gently pushes players apart when they get too close to each other. */
  private separatePlayers(active: Player[]): void {
    const minimum = PLAYER.personalSpace;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i]!.body;
        const b = active[j]!.body;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= minimum) continue;
        if (d < 1e-4) {
          dx = 1;
          dz = 0;
          d = 1;
        }
        const push = ((minimum - Math.min(d, minimum)) / 2) * 0.5 + 0.005;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
        resolveCircle(a, PLAYER.radius, COLLIDERS);
        resolveCircle(b, PLAYER.radius, COLLIDERS);
      }
    }
  }

  private throwSnowball(p: Player, input: PlayerInput): void {
    const launch = launchSnowball(p.body);
    const ball: Snowball = {
      id: this.nextSnowballId++,
      owner: p.id,
      seq: input.seq,
      launch,
      age: 0,
      rewind: clamp(this.time - input.viewTime, 0, NET.maxRewindMs),
      position: { ...launch.origin },
    };
    this.snowballs.set(ball.id, ball);
    p.stats.thrown++;
    this.events.throw({
      id: ball.id,
      owner: p.id,
      seq: input.seq,
      t: this.time,
      origin: roundVec(launch.origin),
      velocity: roundVec(launch.velocity),
    });
  }

  private stepSnowball(ball: Snowball, fighters: Player[]): void {
    const from = { ...ball.position };
    ball.age += DT;
    const to = snowballAt(ball.launch, ball.age, ball.position);

    const world = sweepWorld(from, to, COLLIDERS);
    let nearest = world ? world.t : Infinity;
    let target: Player | null = null;
    let targetThen = { x: 0, z: 0 };
    for (const p of fighters) {
      if (p.id === ball.owner || p.outAt !== null || p.protectedUntil > this.time) continue;
      const then = this.positionAgo(p, ball.rewind);
      const t = sweepPlayer(from, to, then.x, then.z);
      if (t !== null && t < nearest) {
        nearest = t;
        target = p;
        targetThen = then;
      }
    }

    if (nearest > 1) {
      if (ball.age >= SNOWBALL.lifetime) this.finish(ball, { ...to });
      return;
    }
    const point = {
      x: lerp(from.x, to.x, nearest),
      y: lerp(from.y, to.y, nearest),
      z: lerp(from.z, to.z, nearest),
    };
    if (target) {
      // Judged against where the target was; shown where the target is now.
      point.x += target.body.x - targetThen.x;
      point.z += target.body.z - targetThen.z;
      this.finish(ball, point, target);
    } else {
      this.finish(ball, point);
    }
  }

  private positionAgo(p: Player, ms: number): { x: number; z: number } {
    const ticks = Math.min(ms / TICK_MS, HISTORY_TICKS - 2);
    const whole = Math.floor(ticks);
    const at = (back: number) =>
      p.history[(((this.tickCount - back) % HISTORY_TICKS) + HISTORY_TICKS) % HISTORY_TICKS]!;
    const newer = at(whole);
    const older = at(whole + 1);
    const f = ticks - whole;
    return { x: lerp(newer.x, older.x, f), z: lerp(newer.z, older.z, f) };
  }

  private finish(ball: Snowball, point: Vec3, target?: Player): void {
    this.snowballs.delete(ball.id);
    const event: ImpactEvent = {
      id: ball.id,
      owner: ball.owner,
      seq: ball.seq,
      t: this.time,
      point: roundVec(point),
    };
    const owner = this.players.get(ball.owner);
    if (!target) {
      if (owner) owner.stats.streak = 0;
    } else {
      target.stats.timesHit++;
      if (owner) {
        const distance = Math.hypot(
          point.x - ball.launch.origin.x,
          point.z - ball.launch.origin.z,
        );
        const { forHitting, forBeingHit, knockout } = this.rules;
        owner.score += forHitting;
        target.score = Math.max(0, target.score + forBeingHit);
        if (knockout && target.score === 0) target.outAt = this.time;
        const s = owner.stats;
        s.hits++;
        s.streak++;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.longestHit = Math.max(s.longestHit, distance);
        s.hitsOn.set(target.id, (s.hitsOn.get(target.id) ?? 0) + 1);
        event.hit = {
          target: target.id,
          distance: round(distance, 1),
          score: owner.score,
          targetScore: target.score,
          out: target.outAt !== null,
        };
      }
    }
    this.events.impact(event);
    const { pointsToWin } = this.rules;
    if (owner && pointsToWin !== null && owner.score >= pointsToWin) this.win(owner);
    this.checkLastStanding();
  }

  snapshot(): Snapshot {
    return {
      t: Math.round(this.time),
      players: this.fighters.map((p) => [
        p.id,
        round(p.body.x, 3),
        round(p.body.z, 3),
        round(p.body.vx, 2),
        round(p.body.vz, 2),
        round(p.body.yaw, 3),
        round(p.body.pitch, 3),
        p.lastSeq,
        p.protectedUntil > this.time ? 1 : 0,
      ]),
    };
  }
}

const roundVec = (v: Vec3): Vec3 => ({ x: round(v.x, 3), y: round(v.y, 3), z: round(v.z, 3) });
