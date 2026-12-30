/** Choosing a costume, with the player's own face in every one. */
import * as THREE from 'three';
import { PLAYER_COLORS } from '../../../../shared/config.ts';
import { COSTUMES, type Costume, type Look } from '../../../../shared/look.ts';
import { Character } from '../../render/character.ts';
import type { FacePictures } from '../../render/faces.ts';
import { QUALITY } from '../../render/quality.ts';

const NAMES: Record<Costume, string> = {
  santa: 'Santa',
  elf: 'Elf',
  snowman: 'Snowman',
  reindeer: 'Reindeer',
  gingerbread: 'Gingerbread',
  pajamas: 'Pajamas',
};
const COLORS = PLAYER_COLORS.slice(0, 8);
const THUMBNAIL = 176;

const $ = (id: string) => document.getElementById(id)!;

export const randomLook = (): Look => ({
  costume: COSTUMES[Math.floor(Math.random() * COSTUMES.length)]!,
  color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
});

export class Wardrobe {
  private readonly section = $('step-look');
  private readonly stage = $('stage');
  private readonly done: (look: Look) => void;
  private look: Look = randomLook();
  private faces: FacePictures | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  private readonly lights: THREE.Light[];
  private model: Character | null = null;
  private stageSize = { w: 1, h: 1 };
  /** Costumes whose small pictures are missing or in the wrong colour. */
  private undrawn: Costume[] = [];

  constructor(done: (look: Look) => void) {
    this.done = done;
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(2, 4, -5);
    this.lights = [new THREE.HemisphereLight(0xffffff, 0x9fb0dd, 2.6), sun];
    this.scene.add(...this.lights);

    $('look-done').addEventListener('click', () => {
      this.close();
      this.done(this.look);
    });
    $('colors').append(
      ...COLORS.map((color) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.background = `#${color.toString(16).padStart(6, '0')}`;
        b.dataset.color = String(color);
        b.setAttribute('aria-label', 'Colour');
        b.addEventListener('click', () => this.choose({ ...this.look, color }));
        return b;
      }),
    );
    $('costumes').append(
      ...COSTUMES.map((costume) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.costume = costume;
        const picture = document.createElement('canvas');
        picture.width = picture.height = THUMBNAIL;
        const name = document.createElement('span');
        name.textContent = NAMES[costume];
        b.append(picture, name);
        b.addEventListener('click', () => this.choose({ ...this.look, costume }));
        return b;
      }),
    );
  }

  /** `faces` null means a cartoon face. */
  open(look: Look, faces: FacePictures | null): void {
    this.faces = faces;
    this.look = look;
    this.section.hidden = false;
    this.markChoices();
    // Starting 3D graphics can take a phone several seconds. Let the page and
    // its button appear first, or the previous page seems to have frozen.
    requestAnimationFrame(() => setTimeout(() => void this.startPreview()));
  }

  /** The preview is a bonus: everything else works while it loads, or if it fails. */
  private async startPreview(): Promise<void> {
    if (this.section.hidden || this.renderer) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer = renderer;
    renderer.toneMapping = THREE.NeutralToneMapping;
    this.setModel();
    await renderer.compileAsync(this.scene, this.camera);
    if (this.renderer !== renderer) return; // They have already moved on.

    this.stage.replaceChildren(renderer.domElement);
    this.undrawn = [...COSTUMES];
    let last = performance.now();
    let untilAct = 1.6;
    let act = 0;
    renderer.setAnimationLoop(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      untilAct -= dt;
      if (untilAct <= 0) {
        // Show off all three faces in turn.
        untilAct = 2.8;
        if (act++ % 2 === 0) this.model!.throwSnowball();
        else this.model!.getHit();
      }
      this.fitStage();
      // One small picture per frame keeps the page responsive.
      const next = this.undrawn.shift();
      if (next) this.drawThumbnail(next);
      this.drawStage(dt, Math.sin(now / 1400) * 0.55);
    });
  }

  private close(): void {
    this.section.hidden = true;
    this.model?.dispose();
    this.model = null;
    this.scene.clear();
    this.scene.add(...this.lights);
    this.renderer?.setAnimationLoop(null);
    this.renderer?.dispose();
    this.stage.replaceChildren();
    // Phones allow only a few 3D views at once, and the game needs one.
    this.renderer?.forceContextLoss();
    this.renderer = null;
  }

  private choose(look: Look): void {
    if (look.color !== this.look.color) this.undrawn = [...COSTUMES];
    this.look = look;
    this.markChoices();
    if (this.renderer) this.setModel();
  }

  private markChoices(): void {
    const { costume, color } = this.look;
    for (const b of document.querySelectorAll<HTMLElement>('#costumes button')) {
      b.setAttribute('aria-pressed', String(b.dataset.costume === costume));
    }
    for (const b of document.querySelectorAll<HTMLElement>('#colors button')) {
      b.setAttribute('aria-pressed', String(b.dataset.color === String(color)));
    }
  }

  private setModel(): void {
    if (this.model) {
      this.scene.remove(this.model.group);
      this.model.dispose();
    }
    this.model = this.dress(this.look.costume);
    this.scene.add(this.model.group);
  }

  private dress(costume: Costume): Character {
    const info = {
      id: 0, name: '', isBot: false, face: 0, photos: null, score: 0, out: false, costume, color: this.look.color,
    };
    const model = new Character(info, QUALITY.phone, null);
    if (this.faces) model.setFaces(this.faces);
    return model;
  }

  private fitStage(): void {
    const renderer = this.renderer!;
    const { clientWidth: w, clientHeight: h } = this.stage;
    const ratio = Math.min(window.devicePixelRatio, 2);
    if (w === this.stageSize.w && h === this.stageSize.h && renderer.getPixelRatio() === ratio) return;
    this.stageSize = { w, h };
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
  }

  /** Draws in a corner of the stage, copies that out, and leaves it to be drawn over. */
  private drawThumbnail(costume: Costume): void {
    const renderer = this.renderer!;
    const canvas = renderer.domElement;
    const size = Math.min(canvas.width, canvas.height, THUMBNAIL * 2);
    const ratio = renderer.getPixelRatio();
    const model = this.dress(costume);
    this.scene.remove(this.model!.group);
    this.scene.add(model.group);
    this.camera.aspect = 1;
    this.camera.position.set(0.6, 1.95, -4.3);
    this.camera.lookAt(0, 1.78, 0);
    this.camera.updateProjectionMatrix();
    model.update(0, 0, 0, this.camera);
    renderer.setViewport(0, 0, size / ratio, size / ratio);
    renderer.render(this.scene, this.camera);
    renderer.setViewport(0, 0, this.stageSize.w, this.stageSize.h);

    const picture = document.querySelector<HTMLCanvasElement>(`#costumes [data-costume=${costume}] canvas`)!;
    const ctx = picture.getContext('2d')!;
    ctx.clearRect(0, 0, THUMBNAIL, THUMBNAIL);
    ctx.drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, THUMBNAIL, THUMBNAIL);
    this.scene.remove(model.group);
    model.dispose();
    this.scene.add(this.model!.group);
  }

  private drawStage(dt: number, turn: number): void {
    this.camera.aspect = this.stageSize.w / this.stageSize.h;
    this.camera.position.set(0, 1.7, -5.6);
    this.camera.lookAt(0, 1.27, 0);
    this.camera.updateProjectionMatrix();
    this.model!.group.rotation.y = turn;
    this.model!.update(dt, 0, 0, this.camera);
    this.renderer!.render(this.scene, this.camera);
  }
}
