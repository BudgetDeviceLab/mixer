import { DT, type ROUND } from '../shared/config.ts';
import { seededRandom } from '../shared/math.ts';
import type { ImpactEvent, PlayerId, ThrowEvent, Victory } from '../shared/protocol.ts';
import type { PlayerBody, PlayerInput } from '../shared/simulation.ts';
import { Game, type Player } from '../server/game.ts';

export const body = (over: Partial<PlayerBody> = {}): PlayerBody => ({
  x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, cooldown: 0, ...over,
});

export const input = (over: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1, moveX: 0, moveZ: 0, yaw: 0, pitch: 0, fire: false, viewTime: Infinity, ...over,
});

export const ticks = (seconds: number) => Math.round(seconds / DT);

/** A game with a fixed random seed that records its events. */
export function testGame(round?: Partial<typeof ROUND>) {
  const throws: ThrowEvent[] = [];
  const impacts: ImpactEvent[] = [];
  const left: PlayerId[] = [];
  const victories: Victory[] = [];
  const game = new Game(
    {
      player() {},
      left: (id) => left.push(id),
      throw: (e) => throws.push(e),
      impact: (e) => impacts.push(e),
      victory: (v) => victories.push(v),
      newGame() {},
    },
    { round, random: seededRandom(1) },
  );
  const seqs = new Map<Player, number>();
  /** Sends one input numbered after the player's previous one. */
  const send = (p: Player, over: Partial<PlayerInput> = {}) => {
    const seq = (seqs.get(p) ?? 0) + 1;
    seqs.set(p, seq);
    game.queueInput(p, input({ yaw: p.body.yaw, pitch: p.body.pitch, viewTime: game.time, ...over, seq }));
  };
  const run = (count: number) => {
    for (let i = 0; i < count; i++) game.tick();
  };
  /** Adds a player at an exact spot with spawn protection already over. */
  const place = (name: string, x: number, z: number, yaw = 0) => {
    const p = game.addPlayer(name);
    Object.assign(p.body, { x, z, yaw });
    for (const h of p.history) Object.assign(h, { x, z });
    p.protectedUntil = 0;
    return p;
  };
  return { game, throws, impacts, left, victories, send, run, place };
}

/** Just enough of a JPEG to have a size. `mark` makes different ones differ. */
export function jpeg(mark: number, size = 256): Buffer {
  const b = Buffer.alloc(40, mark);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8]);
  b.writeUInt16BE(size, 13);
  b.writeUInt16BE(size, 15);
  return b;
}
