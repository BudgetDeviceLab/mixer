/**
 * Computer-controlled players. A bot only ever produces PlayerInputs, exactly
 * like a phone does, so it obeys the same movement, cooldown and hit rules.
 */
import { BOTS, DT, PLAYER, SNOWBALL } from '../../shared/config.ts';
import { sweepColliders } from '../../shared/colliders.ts';
import { clamp, lerp, wrapAngle, yawToward } from '../../shared/math.ts';
import { pitchToHit } from '../../shared/simulation.ts';
import { COLLIDERS } from '../../shared/world.ts';
import type { Game, Player } from '../game.ts';
import { NavGrid, type Point } from './nav.ts';

class Bot {
  readonly player: Player;
  private readonly game: Game;
  private readonly nav: NavGrid;
  private readonly random: () => number;

  private seq = 0;
  private route: Point[] = [];
  private target: Player | null = null;
  private lookAgainIn = 0;
  private throwIn: number;
  private aimError = { yaw: 0, pitch: 0 };
  private strafe = 1;
  private stuckFor = 0;

  constructor(player: Player, game: Game, nav: NavGrid, random: () => number) {
    this.player = player;
    this.game = game;
    this.nav = nav;
    this.random = random;
    this.throwIn = this.between(...BOTS.throwInterval);
    this.newAimError();
  }

  update(): void {
    const me = this.player.body;
    this.lookAgainIn -= DT;
    this.throwIn -= DT;
    if (this.lookAgainIn <= 0) {
      this.lookAgainIn = this.between(0.4, 0.9);
      this.target = this.chooseTarget();
      if (this.random() < 0.3) this.strafe *= -1;
    }
    if (this.target && (!this.target.active || this.target.outAt !== null)) this.target = null;

    // Decide which way to walk, as a world-space direction.
    let walkX = 0;
    let walkZ = 0;
    const next = this.nextWaypoint();
    if (next) {
      const d = Math.hypot(next.x - me.x, next.z - me.z) || 1;
      walkX = (next.x - me.x) / d;
      walkZ = (next.z - me.z) / d;
    }

    let yaw = next ? yawToward(walkX, walkZ) : me.yaw;
    let pitch = 0;
    let fire = false;
    if (this.target) {
      const aim = this.aimAt(this.target);
      yaw = aim.yaw + this.aimError.yaw;
      pitch = aim.pitch + this.aimError.pitch;
      if (aim.distance < 7) {
        // Close enough: circle around them rather than charging in.
        const away = aim.distance < 4 ? -0.8 : 0;
        const sin = Math.sin(aim.yaw);
        const cos = Math.cos(aim.yaw);
        walkX = cos * this.strafe * 0.8 - sin * away;
        walkZ = -sin * this.strafe * 0.8 - cos * away;
      }
      const onTarget = Math.abs(wrapAngle(yaw - me.yaw)) < 0.06;
      if (onTarget && this.throwIn <= 0) {
        fire = true;
        this.throwIn = this.between(...BOTS.throwInterval);
        this.newAimError();
      }
    }

    const maxTurn = BOTS.turnSpeed * DT;
    const newYaw = me.yaw + clamp(wrapAngle(yaw - me.yaw), -maxTurn, maxTurn);
    const newPitch = lerp(me.pitch, pitch, 0.25);

    // Convert the walking direction to joystick axes relative to where we look.
    const sin = Math.sin(newYaw);
    const cos = Math.cos(newYaw);
    this.game.queueInput(this.player, {
      seq: ++this.seq,
      moveX: (walkX * cos - walkZ * sin) * BOTS.pace,
      moveZ: (-walkX * sin - walkZ * cos) * BOTS.pace,
      yaw: newYaw,
      pitch: newPitch,
      fire,
      viewTime: this.game.time,
    });
    this.watchForGettingStuck(walkX !== 0 || walkZ !== 0);
  }

  private nextWaypoint(): Point | undefined {
    const me = this.player.body;
    while (this.route[0] && Math.hypot(this.route[0].x - me.x, this.route[0].z - me.z) < 0.7) {
      this.route.shift();
    }
    if (this.route.length === 0) this.route = this.nav.path(me, this.chooseDestination());
    return this.route[0];
  }

  /** Usually heads toward another player, sometimes just goes for a wander. */
  private chooseDestination(): Point {
    const others = this.game.fighters.filter((p) => p !== this.player);
    if (others.length > 0 && this.random() < 0.6) {
      const other = others[Math.floor(this.random() * others.length)]!;
      return { x: other.body.x, z: other.body.z };
    }
    return this.nav.randomOpenPoint(this.random);
  }

  private chooseTarget(): Player | null {
    const me = this.player.body;
    let best: Player | null = null;
    let bestScore = Infinity;
    for (const p of this.game.fighters) {
      if (p === this.player || p.protectedUntil > this.game.time) continue;
      const d = Math.hypot(p.body.x - me.x, p.body.z - me.z);
      if (d > BOTS.sightRange || !this.canSee(p)) continue;
      // Nearest first, with some whim so they don't all gang up on one person.
      const score = d + this.random() * 6 - (p === this.target ? 3 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  private canSee(p: Player): boolean {
    const me = this.player.body;
    const a = { x: me.x, y: PLAYER.eyeHeight, z: me.z };
    const b = { x: p.body.x, y: PLAYER.eyeHeight, z: p.body.z };
    return sweepColliders(a, b, SNOWBALL.radius, COLLIDERS) === null;
  }

  private aimAt(p: Player): { yaw: number; pitch: number; distance: number } {
    const me = this.player.body;
    // Lead a moving target by how long the snowball will take to arrive.
    const flight = Math.hypot(p.body.x - me.x, p.body.z - me.z) / SNOWBALL.speed;
    const dx = p.body.x + p.body.vx * flight - me.x;
    const dz = p.body.z + p.body.vz * flight - me.z;
    const distance = Math.hypot(dx, dz);
    return { yaw: yawToward(dx, dz), pitch: pitchToHit(distance, 1.2) ?? 0, distance };
  }

  private newAimError(): void {
    // Sum of uniforms is close enough to a bell curve.
    const wobble = () => (this.random() + this.random() + this.random() - 1.5) * 2 * BOTS.aimError;
    this.aimError = { yaw: wobble(), pitch: wobble() * 0.6 };
  }

  private watchForGettingStuck(tryingToMove: boolean): void {
    const speed = Math.hypot(this.player.body.vx, this.player.body.vz);
    this.stuckFor = tryingToMove && speed < 0.6 ? this.stuckFor + DT : 0;
    if (this.stuckFor > 0.7) {
      this.stuckFor = 0;
      this.route = [];
      this.strafe *= -1;
    }
  }

  private between(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

export class BotManager {
  private readonly bots: Bot[] = [];
  private readonly game: Game;
  private readonly random: () => number;
  private readonly nav = new NavGrid(COLLIDERS);

  constructor(game: Game, random: () => number = Math.random) {
    this.game = game;
    this.random = random;
  }

  get count(): number {
    return this.bots.length;
  }

  add(): void {
    if (this.game.activePlayers.length >= PLAYER.maxPlayers) return;
    const used = new Set(this.bots.map((b) => b.player.name));
    const free = BOTS.names.filter((n) => !used.has(n));
    const pool = free.length > 0 ? free : BOTS.names;
    const name = pool[Math.floor(this.random() * pool.length)]!;
    this.bots.push(new Bot(this.game.addPlayer(name, { isBot: true }), this.game, this.nav, this.random));
  }

  /** Removes the most recently added bot. Returns false if there are none. */
  remove(): boolean {
    const bot = this.bots.pop();
    if (!bot) return false;
    this.game.remove(bot.player);
    return true;
  }

  /** Call once before every game tick. */
  update(): void {
    for (const bot of this.bots) if (bot.player.outAt === null) bot.update();
  }
}
