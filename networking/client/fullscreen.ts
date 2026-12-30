/**
 * Hides the browser's address bar and buttons where that's possible. Android
 * allows it when the player taps something. iPhones don't offer it to web pages,
 * so there the button simply never appears.
 */
interface LockableOrientation {
  lock?(orientation: 'landscape'): Promise<void>;
}

const supported = () => document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches;

export const canGoFullscreen = () => supported() && !document.fullscreenElement;

/** Must be called directly from a tap, or the browser refuses. */
export async function enterFullscreen(): Promise<void> {
  if (!canGoFullscreen()) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Works even for people who keep their phone's rotation locked.
    await (screen.orientation as LockableOrientation).lock?.('landscape');
  } catch {
    // Playing in an ordinary tab is fine too.
  }
}

export function leaveFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

/** Shows `button` whenever full screen is available but not in use. */
export function offerFullscreen(button: HTMLElement): void {
  const update = () => (button.hidden = !canGoFullscreen());
  document.addEventListener('fullscreenchange', update);
  // Not 'click': the game suppresses those to stop Safari zooming.
  button.addEventListener('pointerup', () => void enterFullscreen());
  update();
}
