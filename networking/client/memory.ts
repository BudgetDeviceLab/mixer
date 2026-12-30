/** What this browser remembers between visits. */
export class Memory {
  private readonly prefix: string;
  private readonly storage: Storage;

  /** The prefix keeps games apart, as in 'snowball' for 'snowball.name'. */
  constructor(prefix: string, storage: Storage) {
    this.prefix = prefix;
    this.storage = storage;
  }

  read(key: string): string | null {
    try {
      return this.storage.getItem(`${this.prefix}.${key}`);
    } catch {
      return null; // Storage can be blocked in private browsing.
    }
  }

  write(key: string, value: string): void {
    try {
      this.storage.setItem(`${this.prefix}.${key}`, value);
    } catch {
      // Fine: it just won't be remembered next time.
    }
  }
}

/** A secret id for this browser, so that its player can leave and come back. */
export function newSessionId(): string {
  // crypto.randomUUID only exists on https pages.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
