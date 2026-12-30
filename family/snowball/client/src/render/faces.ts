/**
 * The three faces on the front of each character's head: photographs if the
 * player took them, otherwise a drawn cartoon.
 */
import type * as THREE from 'three';
import { EXPRESSIONS, PHOTO, photoPath, type Expression } from '../../../shared/look.ts';
import { TAU } from '../../../shared/math.ts';
import type { PlayerInfo } from '../../../shared/protocol.ts';
import { colorTexture, css, drawCanvas } from './textures.ts';

/** Pictures cut to the oval that costumes leave open for the face. */
export type FacePictures = Record<Expression, HTMLCanvasElement>;
export type FaceTextures = Record<Expression, THREE.Texture>;

const SIZE = PHOTO.size;

const each = <T>(make: (e: Expression) => T): Record<Expression, T> => ({
  happy: make('happy'),
  angry: make('angry'),
  shocked: make('shocked'),
});

export const faceTextures = (pictures: FacePictures): FaceTextures => each((e) => colorTexture(pictures[e]));

export function disposeFaces(textures: FaceTextures): void {
  for (const e of EXPRESSIONS) textures[e].dispose();
}

// -- Photographs -------------------------------------------------------------

/** Trims a square photo to the face oval. */
export function cutOut(photo: CanvasImageSource): HTMLCanvasElement {
  return drawCanvas(SIZE, SIZE, (ctx) => {
    ctx.beginPath();
    ctx.ellipse(SIZE / 2, SIZE / 2, SIZE * PHOTO.ovalX, SIZE * PHOTO.ovalY, 0, 0, TAU);
    ctx.clip();
    ctx.drawImage(photo, 0, 0, SIZE, SIZE);
  });
}

/** Downloaded photos by id, kept only in memory. */
const downloads = new Map<string, Promise<FacePictures>>();
/** Waits between attempts, so a moment of bad Wi-Fi doesn't cost anyone their face. */
const RETRY_SECONDS = [1, 2, 4, 8, 15];

function download(id: string): Promise<FacePictures> {
  let pictures = downloads.get(id);
  if (!pictures) {
    pictures = keepTrying(id);
    downloads.set(id, pictures);
    pictures.catch(() => downloads.delete(id));
  }
  return pictures;
}

async function keepTrying(id: string): Promise<FacePictures> {
  for (const seconds of RETRY_SECONDS) {
    try {
      return await downloadOnce(id);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    }
  }
  return downloadOnce(id);
}

async function downloadOnce(id: string): Promise<FacePictures> {
  const load = async (e: Expression) => {
    const image = new Image();
    image.src = photoPath(id, e);
    await image.decode();
    return cutOut(image);
  };
  const [happy, angry, shocked] = await Promise.all(EXPRESSIONS.map(load));
  return { happy: happy!, angry: angry!, shocked: shocked! };
}

export const forgetPhotos = (id: string) => downloads.delete(id);

/**
 * Gives back a cartoon face to use at once, then calls `onPhotos` if and when
 * the player's photographs arrive.
 */
export function facesOf(
  info: Pick<PlayerInfo, 'face' | 'photos'>,
  onPhotos: (pictures: FacePictures) => void,
): FacePictures {
  if (info.photos) {
    download(info.photos).then(onPhotos, () => console.warn('Some photos could not be loaded'));
  }
  return cartoonFace(info.face);
}

// -- Cartoons ----------------------------------------------------------------

interface Features {
  skin: number;
  hair: number;
  eyes: number;
  extra?: 'glasses' | 'moustache' | 'beard' | 'freckles' | 'lashes';
}

const FEATURES: Features[] = [
  { skin: 0xffd3b0, hair: 0x7a4a24, eyes: 0x3f6fb5, extra: 'freckles' },
  { skin: 0x9a6240, hair: 0x231815, eyes: 0x3b2314, extra: 'lashes' },
  { skin: 0xf3c199, hair: 0xe0e0e0, eyes: 0x4d7a5c, extra: 'moustache' },
  { skin: 0xc98b5e, hair: 0x2e1d14, eyes: 0x4a2f1b, extra: 'glasses' },
  { skin: 0xffdfc6, hair: 0xd9812e, eyes: 0x3c8d6b, extra: 'beard' },
  { skin: 0x6e432c, hair: 0x17100d, eyes: 0x2b180f },
  { skin: 0xf6c9a4, hair: 0xe7c25a, eyes: 0x4a86c9, extra: 'lashes' },
  { skin: 0xdfa679, hair: 0x4b2e1c, eyes: 0x5a4632, extra: 'glasses' },
];

const cartoons = new Map<number, FacePictures>();

export function cartoonFace(index: number): FacePictures {
  const i = index % FEATURES.length;
  let set = cartoons.get(i);
  if (!set) {
    const f = FEATURES[i]!;
    set = each((e) => drawCanvas(SIZE, SIZE, (ctx) => paint(ctx, f, e)));
    cartoons.set(i, set);
  }
  return set;
}

function paint(ctx: CanvasRenderingContext2D, f: Features, expression: Expression): void {
  const c = SIZE / 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
  };
  const line = (width: number, stroke: string, path: () => void) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    path();
    ctx.stroke();
  };

  // Skin, softly shaded toward the edge.
  const shade = ctx.createRadialGradient(c - 20, c - 30, 20, c, c, 140);
  shade.addColorStop(0, css(f.skin));
  shade.addColorStop(0.7, css(f.skin));
  shade.addColorStop(1, 'rgba(120, 60, 40, 1)');
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(c, c, SIZE * PHOTO.ovalX, SIZE * PHOTO.ovalY, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (f.extra === 'beard') {
    ellipse(c, 236, 104, 74, css(f.hair));
    ellipse(c, 182, 62, 40, css(f.skin));
  }
  ctx.restore();

  ellipse(56, 158, 24, 17, 'rgba(255, 90, 90, 0.33)');
  ellipse(200, 158, 24, 17, 'rgba(255, 90, 90, 0.33)');

  // Eyes.
  const wide = expression === 'shocked';
  const eyeY = 112;
  for (const side of [-1, 1]) {
    const x = c + side * 42;
    ellipse(x, eyeY, wide ? 29 : 24, wide ? 34 : 27, '#fff');
    const iris = wide ? 11 : 15;
    ellipse(x - side * (expression === 'angry' ? 5 : 2), eyeY + 2, iris, iris, css(f.eyes));
    ellipse(x - side * (expression === 'angry' ? 5 : 2), eyeY + 2, iris * 0.55, iris * 0.55, '#111');
    ellipse(x + 4, eyeY - 6, 5, 5, '#fff');
    if (f.extra === 'lashes') {
      line(5, '#1d1512', () => {
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + side * (0.35 + i * 0.35);
          ctx.moveTo(x + Math.cos(a) * 24, eyeY + Math.sin(a) * 27);
          ctx.lineTo(x + Math.cos(a) * 36, eyeY + Math.sin(a) * 40);
        }
      });
    }
    if (f.extra === 'glasses') {
      line(7, '#2b2b3a', () => ctx.ellipse(x, eyeY, 36, 36, 0, 0, TAU));
    }
    // Brows do most of the acting.
    const tilt = expression === 'angry' ? 20 : expression === 'shocked' ? -7 : -4;
    const lift = expression === 'shocked' ? 62 : expression === 'angry' ? 34 : 46;
    line(13, css(f.hair === 0xe0e0e0 ? 0xf4f4f4 : f.hair), () => {
      ctx.moveTo(x - side * 26, eyeY - lift + tilt);
      ctx.quadraticCurveTo(x, eyeY - lift - 7, x + side * 26, eyeY - lift - tilt * 0.4);
    });
  }
  if (f.extra === 'glasses') line(7, '#2b2b3a', () => { ctx.moveTo(c - 8, eyeY); ctx.lineTo(c + 8, eyeY); });

  // Nose, pink from the cold.
  ellipse(c, 146, 15, 12, 'rgba(240, 90, 80, 0.75)');
  ellipse(c - 4, 142, 4, 3, 'rgba(255, 255, 255, 0.7)');

  // Mouth.
  const mouthY = 184;
  if (expression === 'happy') {
    ctx.fillStyle = '#7b1e28';
    ctx.beginPath();
    ctx.moveTo(c - 46, mouthY - 10);
    ctx.quadraticCurveTo(c, mouthY + 56, c + 46, mouthY - 10);
    ctx.quadraticCurveTo(c, mouthY + 6, c - 46, mouthY - 10);
    ctx.fill();
    line(9, '#fff', () => {
      ctx.moveTo(c - 32, mouthY - 1);
      ctx.quadraticCurveTo(c, mouthY + 13, c + 32, mouthY - 1);
    });
  } else if (expression === 'angry') {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#7b1e28';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(c - 40, mouthY - 10, 80, 30, 12);
    ctx.fill();
    ctx.stroke();
    line(4, '#7b1e28', () => {
      for (let x = -20; x <= 20; x += 20) { ctx.moveTo(c + x, mouthY - 8); ctx.lineTo(c + x, mouthY + 18); }
      ctx.moveTo(c - 38, mouthY + 5);
      ctx.lineTo(c + 38, mouthY + 5);
    });
  } else {
    ellipse(c, mouthY + 14, 25, 34, '#5f1520');
    ellipse(c, mouthY + 32, 16, 13, '#e8707a');
  }

  if (f.extra === 'moustache') {
    for (const side of [-1, 1]) ellipse(c + side * 24, 166, 30, 12, '#f4f4f4', side * 0.28);
  }
  if (f.extra === 'freckles') {
    for (const side of [-1, 1]) {
      for (const [x, y] of [[62, 146], [74, 154], [54, 160], [68, 168]] as const) {
        ellipse(c + side * x, y, 3.2, 3.2, 'rgba(160, 84, 40, 0.6)');
      }
    }
  }
}
