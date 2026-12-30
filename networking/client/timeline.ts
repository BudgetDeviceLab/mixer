/**
 * Keeps time with the laptop and shows its news slightly in the past, so there is
 * nearly always a snapshot on either side of the moment being drawn. Events wait
 * for the same moment. A game extends this to blend its own kind of snapshot.
 */
export class Timeline<Snapshot extends { t: number }> {
  protected snapshots: Snapshot[] = [];
  private events: { t: number; run: () => void }[] = [];
  /** Server time minus local time. Null until the first message arrives. */
  private offset: number | null = null;
  private readonly delayMs: number;

  constructor(delayMs: number) {
    this.delayMs = delayMs;
  }

  /** Forgets everything, for when a new connection is made. */
  reset(): void {
    this.snapshots = [];
    this.events = [];
    this.offset = null;
  }

  /** Local clock reading `now` (ms) corresponding to server time `t`. */
  sync(t: number, now: number): void {
    const sample = t - now;
    // The quickest messages give the truest reading, so jump to those, and only
    // drift slowly toward delayed ones.
    if (this.offset === null || sample > this.offset) this.offset = sample;
    else this.offset += (sample - this.offset) * 0.01;
  }

  push(snapshot: Snapshot, now: number): void {
    this.sync(snapshot.t, now);
    this.snapshots.push(snapshot);
    if (this.snapshots.length > 30) this.snapshots.shift();
  }

  renderTime(now: number): number {
    return now + (this.offset ?? 0) - this.delayMs;
  }

  /** Runs `run` once the display reaches server time `t`. */
  schedule(t: number, run: () => void): void {
    this.events.push({ t, run });
  }

  runDueEvents(renderTime: number): void {
    // Usually empty, and arrives in order.
    while (this.events.length > 0 && this.events[0]!.t <= renderTime) this.events.shift()!.run();
  }

  /** Index of the first snapshot after `renderTime`. The one before it is not later. */
  protected firstAfter(renderTime: number): number {
    let after = this.snapshots.length;
    while (after > 0 && this.snapshots[after - 1]!.t > renderTime) after--;
    return after;
  }
}
