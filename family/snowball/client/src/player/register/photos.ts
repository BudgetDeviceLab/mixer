/**
 * Taking three funny faces. Uses the live camera when the browser allows it, and
 * otherwise the phone's own camera app or a saved picture.
 */
import { EXPRESSIONS, type Expression } from '../../../../shared/look.ts';
import { clamp } from '../../../../shared/math.ts';
import { develop, FRAME_SHARE, type Photo } from './develop.ts';

export type PhotoSet = Record<Expression, Photo>;

const PROMPTS: Record<Expression, { title: string; label: string }> = {
  happy: { title: 'Give us your best Christmas smile!', label: 'Happy' },
  angry: { title: 'Show us your snowball fighting face!', label: 'Fierce' },
  shocked: { title: 'Pretend someone just hit you in the face with a snowball!', label: 'Shocked' },
};

/**
 * intro   explains what is about to happen
 * live    camera preview
 * pick    no live camera: choose a file or open the camera app
 * adjust  fitting a chosen picture into the oval
 * shown   a moment to see the photo just taken
 * review  all three together, with a chance to redo any
 */
type Mode = 'intro' | 'live' | 'pick' | 'adjust' | 'shown' | 'review';

interface Events {
  /** All three exist, though they may still be redone. */
  taken: (photos: PhotoSet) => void;
  /** Moving on, with null for a cartoon face. */
  done: (photos: PhotoSet | null) => void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SHOWN_MS = 900;

export class PhotoStep {
  private readonly section = $('step-photos');
  private readonly frame = $('frame');
  private readonly video = $<HTMLVideoElement>('camera');
  private readonly image = $<HTMLImageElement>('adjust-image');
  private readonly zoom = $<HTMLInputElement>('zoom');
  private readonly events: Events;

  private mode: Mode = 'intro';
  private photos: Partial<PhotoSet> = {};
  private expression: Expression = 'happy';
  private stream: MediaStream | null = null;
  private busy = false;
  /** Position of the picture being adjusted, in shares of the frame. */
  private pan = { x: 0, y: 0 };
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(events: Events) {
    this.events = events;
    const tap = (id: string, run: () => void) => $(id).addEventListener('click', run);
    tap('camera-on', () => void this.startCamera());
    tap('capture', () => void this.capture());
    tap('take-photo', () => $('file-camera').click());
    tap('choose-photo', () => $('file-library').click());
    tap('use-files', () => {
      this.stopCamera();
      this.show('pick');
    });
    tap('use-photo', () => void this.keepAdjusted());
    tap('photos-done', () => this.finish(this.photos as PhotoSet));
    tap('skip-photos', () => this.finish(null));
    for (const id of ['file-camera', 'file-library']) {
      const input = $<HTMLInputElement>(id);
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        input.value = ''; // So that choosing the same picture again works.
        if (file) this.loadFile(file);
      });
    }
    this.listenForAdjusting();
    // Phones switch the camera off when the page is hidden.
    document.addEventListener('visibilitychange', () => {
      if (this.section.hidden || this.mode !== 'live') return;
      if (document.visibilityState === 'hidden') this.stopCamera();
      else void this.startCamera();
    });
  }

  /** `existing` are photos from earlier, which can be kept or redone. */
  open(existing: PhotoSet | null): void {
    this.section.hidden = false;
    this.photos = existing ? { ...existing } : {};
    this.message('');
    if (existing) {
      this.show('review');
      return;
    }
    this.expression = 'happy';
    $('camera-on').textContent = cameraAvailable() ? 'Turn on the camera' : "I'm ready!";
    this.show('intro');
  }

  /** Photos from an earlier visit turned up. Use them unless new ones are under way. */
  offer(existing: PhotoSet | null): void {
    if (existing && !this.section.hidden && this.mode === 'intro') this.open(existing);
  }

  private finish(photos: PhotoSet | null): void {
    this.stopCamera();
    this.section.hidden = true;
    this.events.done(photos);
  }

  private show(mode: Mode): void {
    this.mode = mode;
    this.section.dataset.mode = mode;
    for (const el of this.section.querySelectorAll<HTMLElement>('[data-in]')) {
      el.hidden = !el.dataset.in!.split(' ').includes(mode);
    }
    const titles: Partial<Record<Mode, string>> = {
      intro: 'Time to pull some faces!',
      adjust: 'Fit your face in the oval',
      review: 'Looking good!',
    };
    $('photo-title').textContent = titles[mode] ?? PROMPTS[this.expression].title;
    const step = EXPRESSIONS.indexOf(this.expression);
    [...$('photo-dots').children].forEach((dot, i) => {
      dot.classList.toggle('now', i === step);
      dot.classList.toggle('done', Boolean(this.photos[EXPRESSIONS[i]!]));
    });
    if (mode === 'review') this.drawReview();
    this.section.scrollTop = 0;
  }

  private message(text: string): void {
    $('photo-message').textContent = text;
  }

  // -- Live camera ---------------------------------------------------------

  private async startCamera(): Promise<void> {
    if (!cameraAvailable()) {
      this.show('pick');
      return;
    }
    if (this.busy) return;
    this.busy = true;
    this.message('');
    try {
      this.stopCamera();
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      if (this.section.hidden) return this.stopCamera(); // Skipped meanwhile.
      this.video.srcObject = this.stream;
      this.show('live');
      await this.video.play();
    } catch (error) {
      this.stopCamera();
      const name = (error as DOMException).name;
      this.message(
        name === 'NotAllowedError'
          ? "The camera isn't allowed for this page. No problem: use one of these instead."
          : "The camera didn't start. No problem: use one of these instead.",
      );
      this.show('pick');
    } finally {
      this.busy = false;
    }
  }

  private stopCamera(): void {
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    this.video.srcObject = null;
  }

  private async capture(): Promise<void> {
    const { videoWidth: w, videoHeight: h } = this.video;
    if (!w || this.busy) return;
    this.busy = true;
    try {
      // The square frame shows the middle of the picture.
      const size = Math.min(w, h) * FRAME_SHARE;
      await this.keep(await develop(this.video, { x: (w - size) / 2, y: (h - size) / 2, size }));
    } finally {
      this.busy = false;
    }
  }

  /** Saves a photo, shows it briefly, then moves on. */
  private async keep(photo: Photo): Promise<void> {
    this.photos[this.expression] = photo;
    $('shown-photo').replaceChildren(photo.picture);
    navigator.vibrate?.(30);
    this.show('shown');
    await new Promise((resolve) => setTimeout(resolve, SHOWN_MS));
    if (this.section.hidden) return;
    const next = EXPRESSIONS.find((e) => !this.photos[e]);
    if (next) {
      this.expression = next;
      this.show(this.stream ? 'live' : 'pick');
    } else {
      this.stopCamera();
      this.show('review');
      this.events.taken({ ...(this.photos as PhotoSet) });
    }
  }

  // -- Picture files -------------------------------------------------------

  private loadFile(file: File): void {
    this.message('');
    const url = URL.createObjectURL(file);
    this.image.onload = () => {
      this.pan = { x: 0, y: 0 };
      this.zoom.value = '1';
      this.placeImage();
      this.show('adjust');
    };
    this.image.onerror = () => {
      URL.revokeObjectURL(url);
      this.message("That picture couldn't be opened. Please try another.");
    };
    if (this.image.src) URL.revokeObjectURL(this.image.src);
    this.image.src = url;
  }

  /** Width and height of the picture at the current zoom, in frames. */
  private imageSize(): { w: number; h: number } {
    const { naturalWidth: w, naturalHeight: h } = this.image;
    const scale = Number(this.zoom.value) / Math.min(w, h);
    return { w: w * scale, h: h * scale };
  }

  private placeImage(): void {
    const { w, h } = this.imageSize();
    // Keep some of the picture under the oval at all times.
    this.pan.x = clamp(this.pan.x, -w / 2, w / 2);
    this.pan.y = clamp(this.pan.y, -h / 2, h / 2);
    Object.assign(this.image.style, {
      width: `${w * 100}%`,
      height: `${h * 100}%`,
      left: `${(0.5 + this.pan.x - w / 2) * 100}%`,
      top: `${(0.5 + this.pan.y - h / 2) * 100}%`,
    });
  }

  private listenForAdjusting(): void {
    const { frame, fingers, zoom } = this;
    zoom.addEventListener('input', () => this.placeImage());
    frame.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'adjust') return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      frame.setPointerCapture(e.pointerId);
    });
    frame.addEventListener('pointermove', (e) => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      const spread = () => {
        const [a, b] = [...fingers.values()];
        return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
      };
      const before = spread();
      // With two fingers down each one moves the picture half as far.
      const share = frame.clientWidth * fingers.size;
      this.pan.x += (e.clientX - finger.x) / share;
      this.pan.y += (e.clientY - finger.y) / share;
      finger.x = e.clientX;
      finger.y = e.clientY;
      if (before > 0) {
        const old = Number(zoom.value);
        const now = clamp((old * spread()) / before, Number(zoom.min), Number(zoom.max));
        zoom.value = String(now);
        this.pan.x *= now / old;
        this.pan.y *= now / old;
      }
      this.placeImage();
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      frame.addEventListener(type, (e) => fingers.delete(e.pointerId));
    }
  }

  private async keepAdjusted(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const { w, h } = this.imageSize();
      const pixelsPerFrame = this.image.naturalWidth / w;
      const edge = (length: number, pan: number) => (length / 2 - pan - FRAME_SHARE / 2) * pixelsPerFrame;
      await this.keep(
        await develop(this.image, {
          x: edge(w, this.pan.x), y: edge(h, this.pan.y), size: FRAME_SHARE * pixelsPerFrame,
        }),
      );
    } finally {
      this.busy = false;
    }
  }

  // -- Review --------------------------------------------------------------

  private drawReview(): void {
    $('review').replaceChildren(
      ...EXPRESSIONS.map((e) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', `Retake ${PROMPTS[e].label}`);
        const label = document.createElement('span');
        label.textContent = PROMPTS[e].label;
        button.append(this.photos[e]!.picture, label);
        button.addEventListener('click', () => {
          delete this.photos[e];
          this.expression = e;
          void this.startCamera();
        });
        return button;
      }),
    );
  }
}

/** Browsers only offer the live camera on https pages (and localhost). */
const cameraAvailable = () => Boolean(navigator.mediaDevices?.getUserMedia);
