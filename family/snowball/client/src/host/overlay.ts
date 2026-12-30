/** Leaderboard, news and other text over the television picture. */
import type { PlayerInfo, Victory } from '../../../shared/protocol.ts';
import type { Rules } from '../../../shared/rules.ts';
import { facesOf, type FacePictures } from '../render/faces.ts';
import { drawCanvas } from '../render/textures.ts';

const $ = (id: string) => document.getElementById(id)!;

const SHORT_LIST = 8;
const FEED_LENGTH = 4;
const FEED_SECONDS = 9;

export class Overlay {
  /** Small faces for the leaderboard, by photo id or cartoon number. */
  private readonly pictures = new Map<string, string>();
  private roster: PlayerInfo[] = [];

  setJoin(url: string, qrSvg: string): void {
    // The SVG comes from our own server, generated from the join address.
    $('qr').innerHTML = qrSvg;
    $('join-url').textContent = url.replace(/^https?:\/\//, '');
  }

  setRules({ name, goal }: Rules): void {
    $('rules-name').textContent = name;
    $('goal').textContent = `${goal} the trophy!`;
  }

  private victoryTimer = 0;
  /** Names the winner under their trophy, and later how to start a new game. */
  setVictory(victory: Victory | null): void {
    clearTimeout(this.victoryTimer);
    $('victory').hidden = !victory;
    document.body.classList.toggle('won', victory !== null);
    if (!victory) return;
    const title = $('victory-title');
    title.textContent = `${victory.standings[0]!.name} wins!`;
    // Long names get smaller letters, so as not to cover the trophy.
    title.style.setProperty('--fit', '1');
    title.style.setProperty('--fit', String(Math.min(1, title.clientWidth / title.scrollWidth)));
    $('victory-next').textContent = 'What a snowball fight!';
    this.victoryTimer = window.setTimeout(() => {
      $('victory-next').textContent = 'Tap “Play again” on any phone for a new game';
    }, victory.playAgainInMs);
  }

  setRoster(roster: Iterable<PlayerInfo>): void {
    this.roster = [...roster].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    document.body.classList.toggle('waiting', this.roster.length === 0);
    this.drawBoard();
  }

  toggleFullBoard(): void {
    document.body.classList.toggle('full-board');
    this.drawBoard();
  }

  toggleBigQr(): void {
    document.body.classList.toggle('big-qr');
  }

  private drawBoard(): void {
    const n = this.roster.length;
    $('player-count').textContent = `${n} player${n === 1 ? '' : 's'}`;
    const limit = document.body.classList.contains('full-board') ? n : SHORT_LIST;
    $('ranks').replaceChildren(
      ...this.roster.slice(0, limit).map((p) => {
        const li = document.createElement('li');
        const img = document.createElement('img');
        img.src = this.picture(p);
        img.alt = '';
        const name = document.createElement('span');
        name.textContent = p.name;
        const score = document.createElement('b');
        score.textContent = p.out ? 'OUT' : String(p.score);
        li.classList.toggle('out', p.out);
        li.append(img, name, score);
        return li;
      }),
    );
  }

  private picture(p: PlayerInfo): string {
    const key = p.photos ?? `cartoon ${p.face}`;
    let src = this.pictures.get(key);
    if (!src) {
      const small = ({ happy }: FacePictures) =>
        drawCanvas(112, 112, (ctx) => ctx.drawImage(happy, 0, 0, 112, 112)).toDataURL();
      src = small(facesOf(p, (photos) => {
        this.pictures.set(key, small(photos));
        this.drawBoard();
      }));
      this.pictures.set(key, src);
    }
    return src;
  }

  /** Adds a line of news. Strings in arrays are shown in bold. */
  announce(...parts: (string | [string])[]): void {
    const p = document.createElement('p');
    for (const part of parts) {
      if (typeof part === 'string') {
        p.append(part);
      } else {
        const b = document.createElement('b');
        b.textContent = part[0];
        p.append(b);
      }
    }
    const feed = $('feed');
    feed.append(p);
    while (feed.childElementCount > FEED_LENGTH) feed.firstElementChild!.remove();
    setTimeout(() => p.remove(), FEED_SECONDS * 1000);
  }

  setConnected(connected: boolean): void {
    $('connection').hidden = connected;
  }

  private modeTimer = 0;
  showCameraMode(name: string): void {
    const el = $('camera-mode');
    el.textContent = `🎥 ${name}`;
    el.classList.add('shown');
    clearTimeout(this.modeTimer);
    this.modeTimer = window.setTimeout(() => el.classList.remove('shown'), 1800);
  }
}
