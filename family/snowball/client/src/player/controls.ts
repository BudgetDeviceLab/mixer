/**
 * Thumbs, or a mouse and keyboard, in; movement, aim and throws out.
 *
 *   Left side of the screen    a joystick appears wherever the thumb lands
 *   Right side                 drag to look around
 *   Throw button               throws at once, and dragging from it still aims,
 *                              so the right thumb never has to choose
 */
import { PLAYER } from '../../../shared/config.ts';
import { clamp, wrapAngle } from '../../../shared/math.ts';
import type { Layout } from './layout.ts';

export const CONTROLS = {
  /** Radians turned per pixel dragged. */
  touchSensitivity: 0.0062,
  mouseSensitivity: 0.0024,
  /** Up-down is gentler, since aiming is mostly a matter of turning. */
  verticalFactor: 0.7,
  stickRadius: 58,
  deadZone: 0.14,
  /** Share of the screen's width given to the joystick. */
  stickZone: 0.42,
  /** A tap this long before the next snowball is ready still counts. */
  tapMemoryMs: 350,
};

interface Elements {
  root: HTMLElement;
  stick: HTMLElement;
  knob: HTMLElement;
  throwButton: HTMLElement;
}

export class Controls {
  yaw = 0;
  pitch = 0;
  moveX = 0;
  moveZ = 0;
  private enabled = false;
  private readonly el: Elements;
  private readonly layout: Layout;
  private stick: { pointer: number; x: number; y: number } | null = null;
  /** Fingers currently steering the view, with their last position. */
  private readonly looking = new Map<number, { x: number; y: number }>();
  private readonly keys = new Set<string>();
  private tappedAt = -Infinity;

  constructor(el: Elements, layout: Layout) {
    this.el = el;
    this.layout = layout;
    const { root } = el;
    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      root.addEventListener(type, (e) => this.up(e));
    }
    // Pointer events do the work; this stops Safari's own touch gestures.
    const block = (e: Event) => e.preventDefault();
    for (const type of ['touchstart', 'touchmove', 'touchend', 'contextmenu', 'selectstart']) {
      root.addEventListener(type, block, { passive: false });
    }
    for (const type of ['gesturestart', 'gesturechange']) {
      document.addEventListener(type, block, { passive: false });
    }
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.tap();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.release());
  }

  start(yaw: number): void {
    this.yaw = yaw;
    this.pitch = 0;
    this.enabled = true;
    this.release();
  }

  stop(): void {
    this.enabled = false;
    this.release();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** True if a throw was asked for recently enough to act on. */
  wantsToThrow(now: number): boolean {
    return now - this.tappedAt < CONTROLS.tapMemoryMs;
  }

  /** Call once the throw has happened. */
  threw(): void {
    this.tappedAt = -Infinity;
  }

  /** Combines joystick and keyboard into `moveX` and `moveZ`. */
  update(): void {
    if (this.stick) return;
    const pressed = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    this.moveX = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft');
    this.moveZ = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown');
  }

  /** Puts the idle joystick where the left thumb usually rests. */
  restStick(): void {
    if (this.stick) return;
    const { style } = this.el.stick;
    style.left = 'calc(96px + var(--safe-left))';
    style.top = `${this.layout.height - 98}px`;
    this.el.knob.style.translate = '';
  }

  private tap(): void {
    this.tappedAt = performance.now();
  }

  private down(e: PointerEvent): void {
    // Buttons that aren't part of playing look after themselves.
    if (!this.enabled || (e.target as Element).closest('[data-not-a-control]')) return;
    if (e.pointerType === 'mouse') {
      this.mouseDown(e);
      return;
    }
    const at = this.layout.toGame(e.clientX, e.clientY);
    const onButton = this.el.throwButton.contains(e.target as Node);
    if (onButton) {
      this.tap();
      this.el.throwButton.classList.add('pressed');
    }
    if (!onButton && !this.stick && at.x < this.layout.width * CONTROLS.stickZone) {
      this.stick = { pointer: e.pointerId, ...at };
      this.el.stick.style.left = `${at.x}px`;
      this.el.stick.style.top = `${at.y}px`;
      this.el.stick.classList.add('active');
    } else {
      this.looking.set(e.pointerId, at);
    }
    // Keep receiving this finger wherever it goes.
    this.el.root.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent): void {
    if (!this.enabled) return;
    if (document.pointerLockElement === this.el.root) {
      this.look(e.movementX, e.movementY, CONTROLS.mouseSensitivity);
      return;
    }
    const at = this.layout.toGame(e.clientX, e.clientY);
    if (this.stick?.pointer === e.pointerId) {
      this.pushStick(at.x - this.stick.x, at.y - this.stick.y);
      return;
    }
    const last = this.looking.get(e.pointerId);
    if (!last) return;
    this.look(at.x - last.x, at.y - last.y, CONTROLS.touchSensitivity);
    last.x = at.x;
    last.y = at.y;
  }

  private up(e: PointerEvent): void {
    if (this.stick?.pointer === e.pointerId) {
      this.stick = null;
      this.moveX = this.moveZ = 0;
      this.el.stick.classList.remove('active');
      this.restStick();
    }
    this.looking.delete(e.pointerId);
    if (this.looking.size === 0) this.el.throwButton.classList.remove('pressed');
  }

  private mouseDown(e: PointerEvent): void {
    if (document.pointerLockElement === this.el.root) {
      this.tap();
      return;
    }
    // Not every environment allows capturing the mouse; dragging works anyway.
    void Promise.resolve(this.el.root.requestPointerLock?.()).catch(() => {});
    this.looking.set(e.pointerId, this.layout.toGame(e.clientX, e.clientY));
  }

  private pushStick(dx: number, dy: number): void {
    const { stickRadius, deadZone } = CONTROLS;
    const distance = Math.hypot(dx, dy) || 1;
    const push = Math.min(1, distance / stickRadius);
    const ux = dx / distance;
    const uy = dy / distance;
    this.el.knob.style.translate = `${ux * push * stickRadius}px ${uy * push * stickRadius}px`;
    // Start from zero at the edge of the dead zone, reaching full speed early.
    const strength = clamp((push - deadZone) / (0.85 - deadZone), 0, 1);
    this.moveX = ux * strength;
    this.moveZ = -uy * strength;
  }

  private look(dx: number, dy: number, sensitivity: number): void {
    this.yaw = wrapAngle(this.yaw - dx * sensitivity);
    this.pitch = clamp(
      this.pitch - dy * sensitivity * CONTROLS.verticalFactor, -PLAYER.maxPitch, PLAYER.maxPitch,
    );
  }

  private release(): void {
    this.stick = null;
    this.looking.clear();
    this.keys.clear();
    this.moveX = this.moveZ = 0;
    this.tappedAt = -Infinity;
    this.el.stick.classList.remove('active');
    this.el.throwButton.classList.remove('pressed');
    this.restStick();
  }
}
