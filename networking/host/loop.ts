/** Runs a game at a steady rate. */

interface Options {
  /** Simulation steps per second. */
  tickRate: number;
  /** How often to tell everyone about it, per second. At most tickRate. */
  snapshotRate: number;
  tick: () => void;
  broadcast: () => void;
}

export function startLoop({ tickRate, snapshotRate, tick, broadcast }: Options) {
  const step = 1000 / tickRate;
  let last = performance.now();
  let owed = 0;
  let sinceBroadcast = 0;
  let ticks = 0;
  let rate = tickRate;
  let rateFrom = last;

  // Node timers drift, so wake often and run however many steps are due.
  const timer = setInterval(() => {
    const now = performance.now();
    // After the laptop sleeps, carry on instead of simulating the lost time.
    owed = Math.min(owed + now - last, 250);
    last = now;
    let due = false;
    while (owed >= step) {
      owed -= step;
      tick();
      ticks++;
      sinceBroadcast += snapshotRate / tickRate;
      if (sinceBroadcast >= 0.999) {
        sinceBroadcast -= 1;
        due = true;
      }
    }
    if (due) broadcast();
    if (now - rateFrom >= 1000) {
      rate = (ticks * 1000) / (now - rateFrom);
      ticks = 0;
      rateFrom = now;
    }
  }, 5);

  return { stop: () => clearInterval(timer), measuredRate: () => Math.round(rate * 10) / 10 };
}
