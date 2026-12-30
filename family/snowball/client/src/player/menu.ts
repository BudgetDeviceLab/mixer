/** The phone's menu: ways back to a good place when something isn't right. */
import { canGoFullscreen, enterFullscreen } from '@codemixer/networking/client/fullscreen';

interface Actions {
  isPlaying: () => boolean;
  /** Go through the training again. */
  practice: () => void;
  /** Choose new photos or another costume, then carry on. */
  change: () => void;
  leave: () => void;
}

const $ = (id: string) => document.getElementById(id)!;

export function setUpMenu({ isPlaying, practice, change, leave }: Actions): void {
  const panel = $('menu');
  const open = () => {
    const playing = isPlaying();
    for (const el of panel.querySelectorAll<HTMLElement>('[data-playing]')) el.hidden = !playing;
    // Joining is easier upright, so only the game itself offers to fill the screen.
    $('menu-fullscreen').hidden = !playing || !canGoFullscreen();
    $('menu-close').textContent = playing ? 'Keep playing' : 'Close';
    panel.hidden = false;
  };
  const choose = (id: string, action: () => void) =>
    $(id).addEventListener('click', () => {
      panel.hidden = true;
      action();
    });

  $('menu-button').addEventListener('click', open);
  choose('menu-close', () => {});
  choose('menu-practice', practice);
  choose('menu-change', change);
  choose('menu-fullscreen', () => void enterFullscreen());
  choose('menu-reload', () => location.reload());
  choose('menu-leave', leave);
}
