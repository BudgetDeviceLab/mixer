/**
 * Stops the screen from dimming. Browsers only allow this on https pages (or
 * localhost), so over plain http it quietly does nothing.
 */
export function keepAwake(): void {
  const request = () => {
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock?.request('screen').catch(() => {});
  };
  request();
  // The browser drops the lock whenever the page is hidden.
  document.addEventListener('visibilitychange', request);
}
