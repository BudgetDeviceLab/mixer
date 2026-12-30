/** Score, messages and snow on the lens. */
import type { Expression } from '../../../shared/look.ts';
import type { FacePictures } from '../render/faces.ts';

const $ = (id: string) => document.getElementById(id)!;

export class Hud {
  private readonly score = $('score');
  private readonly scoreValue = $('score-value');
  private readonly reticle = $('reticle');
  private readonly throwButton = $('throw');
  private readonly toasts = $('toasts');
  private readonly splats = $('splats');
  private readonly face = document.getElementById('score-face') as HTMLCanvasElement;
  private shownScore = 0;
  private faces: FacePictures | null = null;
  private expression: Expression | null = null;

  setName(name: string): void {
    $('score-name').textContent = name;
  }

  setFaces(faces: FacePictures): void {
    this.faces = faces;
    this.expression = null;
  }

  setExpression(expression: Expression): void {
    if (!this.faces || expression === this.expression) return;
    this.expression = expression;
    const ctx = this.face.getContext('2d')!;
    ctx.clearRect(0, 0, this.face.width, this.face.height);
    ctx.drawImage(this.faces[expression], 0, 0, this.face.width, this.face.height);
  }

  setScore(value: number): void {
    if (value === this.shownScore) return;
    this.scoreValue.textContent = String(value);
    // Some rules count down. Zero is only ever a fresh start or being out.
    if (value > 0) {
      this.score.classList.remove('bump');
      void this.score.offsetWidth; // Restarts the animation.
      this.score.classList.add('bump');
    }
    this.shownScore = value;
  }

  /** Knocked out: the controls make way for a message. */
  setOut(out: boolean): void {
    $('game').classList.toggle('is-out', out);
    $('out').hidden = !out;
  }

  /** How many are still in the fight. */
  setStanding(count: number): void {
    $('out-standing').textContent = `${count} still standing`;
  }

  /** 0 just after a throw, 1 when the next snowball is ready. */
  setReady(fraction: number): void {
    this.throwButton.style.setProperty('--ready', fraction.toFixed(2));
  }

  setLikelyHit(likely: boolean): void {
    this.reticle.classList.toggle('likely', likely);
  }

  toast(text: string, kind: 'good' | 'bad' | 'plain' = 'plain'): void {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = text;
    el.addEventListener('animationend', () => el.remove());
    this.toasts.append(el);
    while (this.toasts.childElementCount > 2) this.toasts.firstElementChild!.remove();
  }

  clearToasts(): void {
    this.toasts.replaceChildren();
  }

  /** Covers the screen in blobs of snow for a moment. */
  splat(): void {
    const between = (min: number, max: number) => min + Math.random() * (max - min);
    for (let i = 0; i < 9; i++) {
      const el = document.createElement('div');
      el.className = 'splat';
      const size = i < 2 ? between(34, 48) : between(7, 24);
      // Opposite corners add up to 100%, which leaves no straight edges.
      const [a, b, c, d] = [between(32, 68), between(32, 68), between(32, 68), between(32, 68)];
      Object.assign(el.style, {
        width: `${size}vmin`,
        height: `${size * between(0.8, 1.1)}vmin`,
        left: `${between(0, 80)}%`,
        top: `${between(-5, 70)}%`,
        borderRadius: `${a}% ${100 - a}% ${100 - b}% ${b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`,
        animationDelay: `${between(0, 60)}ms`,
      });
      el.addEventListener('animationend', () => el.remove());
      this.splats.append(el);
    }
  }
}
