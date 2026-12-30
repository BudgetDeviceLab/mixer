/** On-screen menu for whoever is running the laptop. */
import type { HostCommand } from '../../../shared/protocol.ts';

export interface Action {
  label: string;
  run: () => void;
  /** Only on the computer running the server. */
  hostOnly?: boolean;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const HIDE_AFTER_MS = 3500;

export class Menu {
  private readonly panel = $('menu');
  private idleTimer = 0;

  constructor(send: (command: HostCommand) => void) {
    $('menu-button').addEventListener('click', () => this.open(Boolean(this.panel.hidden)));
    $('bots-more').addEventListener('click', () => send('addBot'));
    $('bots-less').addEventListener('click', () => send('removeBot'));
    $('bots-none').addEventListener('click', () => send('removeAllBots'));
    // Give the keyboard back, or Space would press the same button again.
    for (const el of [this.panel, $('menu-button')]) {
      el.addEventListener('click', () => (document.activeElement as HTMLElement | null)?.blur());
    }
    window.addEventListener('mousemove', () => this.wake());
    this.wake();
  }

  /** Adds a button for each keyboard shortcut. */
  build(actions: Record<string, Action>, canControl: boolean): void {
    $('bot-row').hidden = !canControl;
    $('menu-actions').replaceChildren(
      ...Object.entries(actions)
        .filter(([, a]) => canControl || !a.hostOnly)
        .map(([key, a]) => {
          const button = document.createElement('button');
          const kbd = document.createElement('kbd');
          kbd.textContent = key.toUpperCase();
          button.append(a.label, kbd);
          button.addEventListener('click', () => {
            this.open(false);
            a.run();
          });
          return button;
        }),
    );
  }

  open(open: boolean): void {
    this.panel.hidden = !open;
    this.wake();
  }

  setBotCount(count: number): void {
    $('bot-count').textContent = String(count);
    $<HTMLButtonElement>('bots-less').disabled = count === 0;
    $<HTMLButtonElement>('bots-none').disabled = count === 0;
  }

  /** Shows the mouse pointer and menu button, then hides them after a while. */
  private wake(): void {
    document.body.classList.remove('idle-mouse');
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (this.panel.hidden) document.body.classList.add('idle-mouse');
    }, HIDE_AFTER_MS);
  }
}
