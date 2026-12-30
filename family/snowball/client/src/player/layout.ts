/**
 * Keeps the game landscape. Many people lock their phone to portrait, and then
 * "please rotate your phone" does nothing, so on a portrait screen the game is
 * drawn sideways instead: turning the phone makes it upright either way.
 */
export class Layout {
  /** Size of the game area in CSS pixels, always at least as wide as tall. */
  width = 1;
  height = 1;
  sideways = false;
  private readonly root: HTMLElement;
  private readonly onChange: () => void;

  constructor(root: HTMLElement, onChange: () => void) {
    this.root = root;
    this.onChange = onChange;
    const update = () => this.update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.addEventListener('orientationchange', () => {
      // iPhones report the new size some time after announcing the turn.
      update();
      setTimeout(update, 150);
      setTimeout(update, 500);
    });
  }

  update(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.sideways = h > w && matchMedia('(pointer: coarse)').matches;
    this.width = this.sideways ? h : w;
    this.height = this.sideways ? w : h;
    const { style } = this.root;
    style.width = `${this.width}px`;
    style.height = `${this.height}px`;
    style.transformOrigin = '0 0';
    style.transform = this.sideways ? `translateX(${w}px) rotate(90deg)` : '';
    this.root.classList.toggle('sideways', this.sideways);
    window.scrollTo(0, 0);
    this.onChange();
  }

  /** Converts a touch position on the screen to a position in the game area. */
  toGame(clientX: number, clientY: number): { x: number; y: number } {
    return this.sideways ? { x: clientY, y: this.height - clientX } : { x: clientX, y: clientY };
  }
}
