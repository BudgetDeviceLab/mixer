/** Messages every game has, whatever its rules. A game's own messages extend these. */

export interface CommonToHost {
  /** Leaves the game but keeps the connection. */
  leave: () => void;
  /** Something went wrong in the browser. Shown in the terminal on the laptop. */
  trouble: (what: string) => void;
}

export interface CommonToBrowser {
  /** This session was opened somewhere else, so this connection is retired. */
  replaced: () => void;
}

/** The secret random id a browser keeps so that its player can come back. */
export const isSessionId = (raw: unknown): raw is string =>
  typeof raw === 'string' && /^[\w-]{16,64}$/.test(raw);
