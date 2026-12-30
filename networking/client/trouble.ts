/**
 * Tells the terminal on the laptop when something goes wrong on a phone, since nobody
 * can see a phone's own error console.
 */
/** Long enough that someone would think a button was broken. */
const FREEZE_MS = 1500;

/** `where` names the part of the page being shown, to make reports easier to follow. */
export function reportTrouble(send: (what: string) => void, where: () => string): void {
  const report = (what: string) => send(`${what} [${where()}]`);

  window.addEventListener('error', (e) => {
    if (e.message) report(`${e.message} at ${e.filename?.split('/').pop()}:${e.lineno}:${e.colno}`);
  });
  window.addEventListener('unhandledrejection', (e) => report(`Unhandled: ${String(e.reason?.stack ?? e.reason)}`));
  // These don't bubble, but can be caught on the way down.
  document.addEventListener('webglcontextlost', () => report('Lost the 3D graphics'), true);
  try {
    new PerformanceObserver((list) => {
      for (const { duration } of list.getEntries()) {
        if (duration >= FREEZE_MS) report(`Froze for ${(duration / 1000).toFixed(1)} seconds`);
      }
    }).observe({ type: 'longtask' });
  } catch {
    // Safari doesn't measure this.
  }
}
