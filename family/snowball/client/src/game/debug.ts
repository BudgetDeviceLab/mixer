/** Performance readout. Press ` or add ?debug to the address. */
import type { Connection } from '../net/connection.ts';
import type { GameView } from './view.ts';

export class DebugOverlay {
  private readonly el = document.createElement('div');
  private frames = 0;
  private since = performance.now();
  private readonly socket: Connection;
  private readonly view: GameView;

  constructor(parent: HTMLElement, socket: Connection, view: GameView) {
    this.socket = socket;
    this.view = view;
    this.el.className = 'debug';
    this.el.hidden = !new URLSearchParams(location.search).has('debug');
    parent.append(this.el);
    window.addEventListener('keydown', (e) => {
      if (e.key === '`') this.el.hidden = !this.el.hidden;
    });
  }

  frame(now: number): void {
    this.frames++;
    if (now - this.since < 1000) return;
    const fps = (this.frames * 1000) / (now - this.since);
    this.frames = 0;
    this.since = now;
    if (this.el.hidden || !this.socket.connected) return;
    const sent = performance.now();
    this.socket.emit('latency', (info) => {
      const { calls, triangles } = this.view.renderer.info.render;
      const { width, height } = this.view.renderer.domElement;
      this.el.textContent = [
        `${Math.round(fps)} fps`,
        `${width}×${height}`,
        `${Math.round(performance.now() - sent)} ms ping`,
        `${this.view.roster.size} players`,
        `${info.projectiles} snowballs`,
        `server ${info.tickRate}/s`,
        `${calls} draws`,
        `${Math.round(triangles / 1000)}k tris`,
      ].join(' · ');
    });
  }
}
