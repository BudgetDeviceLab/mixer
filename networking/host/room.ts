/**
 * Who is in the room, and which browser owns which player. Knows nothing about
 * any game: a player is whatever the game says it is.
 */
import type { Socket } from 'socket.io';

/** Everyone who should receive live game traffic: players and spectators. */
export const AUDIENCE = 'audience';

/** The parts of a socket used here, so that tests can do without a network. */
export interface RoomSocket {
  join(room: string): unknown;
  leave(room: string): unknown;
  emit(event: 'replaced'): unknown;
}

interface Seat<Player, S> {
  player: Player;
  /** Null while their phone is away. The seat stays theirs. */
  socket: S | null;
}

export class Room<Player, S extends RoomSocket> {
  /** By session id, which only that person's browser knows. */
  private readonly seats = new Map<string, Seat<Player, S>>();
  private readonly bySocket = new Map<S, Seat<Player, S>>();

  /** The player belonging to a session, whether or not they are connected. */
  playerAt(sessionId: string): Player | undefined {
    return this.seats.get(sessionId)?.player;
  }

  /** The player this connection speaks for, if any. */
  playerOf(socket: S): Player | undefined {
    return this.bySocket.get(socket)?.player;
  }

  /**
   * Seats a player. If the same phone opened a second tab, or reconnected before
   * we noticed the old connection was dead, the newest wins, and the connection
   * that lost its place is returned.
   */
  sit(sessionId: string, socket: S, player: Player): S | null {
    this.leave(socket);
    const old = this.seats.get(sessionId)?.socket ?? null;
    if (old) {
      old.emit('replaced');
      this.leave(old);
    }
    const seat = { player, socket };
    this.seats.set(sessionId, seat);
    this.bySocket.set(socket, seat);
    this.watch(socket);
    return old;
  }

  /** Receives everything that happens without taking part. */
  watch(socket: S): void {
    void socket.join(AUDIENCE);
  }

  /** Returns the player who has just gone away, if this connection had one. */
  leave(socket: S): Player | undefined {
    void socket.leave(AUDIENCE);
    const seat = this.bySocket.get(socket);
    if (!seat) return undefined;
    this.bySocket.delete(socket);
    seat.socket = null;
    return seat.player;
  }
}

/** Shows what went wrong on someone's phone in the terminal. */
export function listenForTrouble(socket: Socket, who: () => string): void {
  let troubles = 0;
  socket.on('trouble', (what: unknown) => {
    if (typeof what !== 'string' || ++troubles > 10) return;
    const browser = printable(socket.handshake.headers['user-agent'] ?? '');
    console.warn(`  ⚠️  Trouble for ${who()}: ${printable(what)}\n      ${browser}`);
  });
}

/** Text from a browser, made safe to show in a terminal. */
const printable = (text: string) => text.slice(0, 300).replace(/[\p{Cc}\p{Cf}]/gu, ' ');
