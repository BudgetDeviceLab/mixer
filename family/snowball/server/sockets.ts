/** Connects browsers to the Game: sessions, validation and broadcasting. */
import type { Server, Socket } from 'socket.io';
import { isThisMachine } from '@codemixer/networking/host/addresses';
import { AUDIENCE, listenForTrouble, Room } from '@codemixer/networking/host/room';
import { isSessionId } from '@codemixer/networking/shared/messages';
import { PLAYER } from '../shared/config.ts';
import { parseLook, type Look } from '../shared/look.ts';
import { parseRuleSetId } from '../shared/rules.ts';
import type {
  ClientToServer,
  HostInfo,
  JoinResponse,
  RuleChoice,
  ServerToClient,
} from '../shared/protocol.ts';
import type { PlayerInput } from '../shared/simulation.ts';
import type { BotManager } from './bots/bots.ts';
import type { Game, GameEvents, Player } from './game.ts';
import { cleanName } from './names.ts';
import type { Changes, People } from './people.ts';
import { parsePhotos } from './photos.ts';

export type GameServer = Server<ClientToServer, ServerToClient>;
type GameSocket = Socket<ClientToServer, ServerToClient>;

export function broadcaster(io: GameServer): GameEvents {
  const village = io.to(AUDIENCE);
  return {
    player: (info) => village.emit('player', info),
    left: (id) => village.emit('left', id),
    throw: (e) => village.emit('throw', e),
    impact: (e) => village.emit('impact', e),
    victory: (v) => village.emit('victory', v),
    newGame: (rules) => village.emit('newGame', rules),
  };
}

export function broadcastSnapshot(io: GameServer, game: Game): void {
  // Deliberately not `volatile`: that drops a message whenever the socket is
  // still busy, which it is just after a throw or impact in the same tick. These
  // are under a kilobyte, so a phone that stalls briefly soon catches up.
  io.to(AUDIENCE).emit('snapshot', game.snapshot());
}

interface Options {
  io: GameServer;
  game: Game;
  bots: BotManager;
  people: People;
  joinInfo: () => Promise<Pick<HostInfo, 'joinUrl' | 'qrSvg'>>;
  tickRate: () => number;
}

export function handleSockets({ io, game, bots, people, joinInfo, tickRate }: Options): void {
  const room = new Room<Player, GameSocket>();

  // The first person in picks the rules, and those hold while anyone is playing
  // or on their way in. Every open page is told when that changes.
  const inside = new Set<GameSocket>();
  const tellers = new Set<() => void>();
  let told = '';
  const tellEveryone = () => {
    const now = `${game.rules.id} ${inside.size > 0}`;
    if (now !== told) for (const tell of tellers) tell();
    told = now;
  };

  io.on('connection', (socket) => {
    let canControl = false;
    /** Whose phone this is, once it has said so. */
    let owner = '';

    const tellRules = () => {
      const player = room.playerAt(owner);
      const choice: RuleChoice = {
        choices: Object.values(game.ruleSets),
        current: game.rules.id,
        // Someone coming back to a game of their own just carries on with it.
        settled: inside.size > 0 || (player !== undefined && game.hasBegun(player)),
      };
      socket.emit('rules', choice);
    };
    tellers.add(tellRules);
    tellRules();

    const leave = () => {
      inside.delete(socket);
      tellEveryone();
      const player = room.leave(socket);
      if (player) game.exit(player);
    };

    socket.on('join', (request, reply) => {
      if (typeof reply !== 'function') return;
      const parsed = parseJoin(request);
      if (!parsed) return reply({ ok: false, error: 'Please enter a name.' });
      if (parsed.photos === 'invalid') {
        return reply({ ok: false, error: "Those photos didn't come through. Please take them again." });
      }

      const known = room.playerAt(parsed.sessionId);
      const before = room.playerOf(socket);
      if (before && before !== known) leave();

      if (!known?.active && game.activePlayers.length >= PLAYER.maxPlayers && !bots.remove()) {
        return reply({ ok: false, error: 'The village is full! Try again in a moment.' });
      }

      const person = people.remember(parsed.sessionId, parsed as Changes);
      const photos = person.photosId;
      let player: Player;
      if (known) {
        player = known;
        game.exit(player);
        game.rename(player, person.name);
        Object.assign(player, person.look, { photos });
        game.enter(player);
      } else {
        player = game.addPlayer(person.name, { look: person.look ?? undefined, photos });
      }
      const replaced = room.sit(parsed.sessionId, socket, player);
      if (replaced) inside.delete(replaced);

      owner = parsed.sessionId;
      inside.add(socket);
      tellEveryone();
      const { x, z, yaw } = player.body;
      const response: JoinResponse = {
        ok: true,
        you: player.id,
        spawn: { x, z, yaw },
        roster: game.roster(),
        t: game.time,
        rules: game.rules,
        victory: game.victory,
      };
      reply(response);
    });

    socket.on('save', (request) => {
      const parsed = parseJoin(request);
      if (parsed && parsed.photos !== 'invalid') people.remember(parsed.sessionId, parsed as Changes);
    });

    socket.on('recall', (sessionId, reply) => {
      if (typeof reply !== 'function') return;
      const person = people.get(sessionId);
      owner = person ? sessionId : '';
      tellRules();
      reply(person ? { name: person.name, look: person.look, photos: person.photosId } : null);
    });

    listenForTrouble(socket, () => room.playerOf(socket)?.name ?? 'someone joining');

    socket.on('input', (message) => {
      const player = room.playerOf(socket);
      if (!player) return;
      const input = parseInput(message);
      if (input) game.queueInput(player, input);
    });

    socket.on('chooseRules', (raw) => {
      const rules = parseRuleSetId(raw);
      if (!rules) return;
      inside.add(socket);
      // Choosing what is already being played leaves the scores alone.
      if (inside.size === 1 && rules !== game.rules.id) game.newGame(rules);
      tellEveryone();
    });

    socket.on('playAgain', (rules) => {
      if (!room.playerOf(socket)) return;
      game.playAgain(parseRuleSetId(rules));
      tellEveryone();
    });

    socket.on('leave', () => {
      leave();
      tellRules();
    });
    socket.on('disconnect', () => {
      tellers.delete(tellRules);
      leave();
    });

    socket.on('latency', (reply) => {
      if (typeof reply === 'function') {
        reply({ tickRate: tickRate(), projectiles: game.snowballs.size });
      }
    });

    // -- Television --------------------------------------------------------

    socket.on('watch', async (reply) => {
      if (typeof reply !== 'function') return;
      canControl = isThisMachine(socket.handshake.address);
      const join = await joinInfo();
      room.watch(socket);
      reply({
        ...join,
        canControl,
        roster: game.roster(),
        t: game.time,
        rules: game.rules,
        victory: game.victory,
      });
    });

    socket.on('host', (command) => {
      if (!canControl) return;
      if (command === 'addBot') bots.add();
      else if (command === 'removeBot') bots.remove();
      else if (command === 'removeAllBots') while (bots.remove());
    });

    socket.on('startOver', (rules) => {
      if (!canControl) return;
      game.newGame(parseRuleSetId(rules));
      tellEveryone();
    });
  });
}

// -- Validation: nothing a browser sends is trusted to be well formed ---------

interface ParsedJoin {
  sessionId: string;
  name: string;
  look?: Look;
  photos: ReturnType<typeof parsePhotos> | undefined | 'invalid';
}

export function parseJoin(raw: unknown): ParsedJoin | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { sessionId, name, look, photos } = raw as Record<string, unknown>;
  if (!isSessionId(sessionId)) return null;
  const cleaned = cleanName(name);
  if (!cleaned) return null;
  return {
    sessionId,
    name: cleaned,
    look: parseLook(look) ?? undefined,
    // Null means "no photos, please", which is different from not saying.
    photos: photos == null ? (photos as null | undefined) : (parsePhotos(photos) ?? 'invalid'),
  };
}

export function parseInput(raw: unknown): PlayerInput | null {
  if (!Array.isArray(raw) || raw.length !== 7) return null;
  if (!raw.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  const [seq, moveX, moveZ, yaw, pitch, fire, viewTime] = raw as number[];
  if (!Number.isSafeInteger(seq) || seq! < 1) return null;
  return {
    seq: seq!,
    // stepPlayer limits speed and pitch; these just need to be sane numbers.
    moveX: Math.max(-1, Math.min(1, moveX!)),
    moveZ: Math.max(-1, Math.min(1, moveZ!)),
    yaw: yaw! % (Math.PI * 2),
    pitch: pitch!,
    fire: fire === 1,
    viewTime: viewTime!,
  };
}
