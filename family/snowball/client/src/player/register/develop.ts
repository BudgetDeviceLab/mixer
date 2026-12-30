/** Turns a camera frame or picture file into a small, evenly lit face photo. */
import { PHOTO } from '../../../../shared/look.ts';
import { clamp, TAU } from '../../../../shared/math.ts';
import { cutOut } from '../../render/faces.ts';

export interface Photo {
  /** What gets sent to the server. */
  jpeg: ArrayBuffer;
  /** Trimmed to the oval, for showing on this phone. */
  picture: HTMLCanvasElement;
}

/**
 * The photo is the middle 80% of the on-screen frame. The guide drawn in
 * index.html marks the oval within it, so keep the two in step.
 */
export const FRAME_SHARE = 0.8;

/** Part of the source to keep: a square, in the source's own pixels. */
export interface Crop {
  x: number;
  y: number;
  size: number;
}

export async function develop(source: CanvasImageSource, crop: Crop): Promise<Photo> {
  const { size } = PHOTO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#888';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, crop.x, crop.y, crop.size, crop.size, 0, 0, size, size);
  brighten(ctx);
  hideBackground(ctx);
  return { jpeg: await toJpeg(canvas), picture: cutOut(canvas) };
}

/** Living rooms at Christmas are dim. Lifts dark faces to a normal brightness. */
function brighten(ctx: CanvasRenderingContext2D): void {
  const { size, ovalX, ovalY } = PHOTO;
  const image = ctx.getImageData(0, 0, size, size);
  const d = image.data;
  let total = 0;
  let count = 0;
  for (let y = 0; y < size; y += 3) {
    for (let x = 0; x < size; x += 3) {
      const u = (x / size - 0.5) / ovalX;
      const v = (y / size - 0.5) / ovalY;
      if (u * u + v * v > 0.7) continue;
      const i = (y * size + x) * 4;
      total += (0.3 * d[i]! + 0.59 * d[i + 1]! + 0.11 * d[i + 2]!) / 255;
      count++;
    }
  }
  const mean = clamp(total / count, 0.02, 0.98);
  // Only ever a gentle change, so that dark skin isn't "corrected" to pale.
  const gamma = clamp(Math.log(0.46) / Math.log(mean), 0.62, 1.1);
  const curve = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * (v / 255) ** gamma);
  for (let i = 0; i < d.length; i += 4) {
    d[i] = curve[d[i]!]!;
    d[i + 1] = curve[d[i + 1]!]!;
    d[i + 2] = curve[d[i + 2]!]!;
  }
  ctx.putImageData(image, 0, 0);
}

/** Paints over the room behind them. Nobody else needs to see that. */
function hideBackground(ctx: CanvasRenderingContext2D): void {
  const { size, ovalX, ovalY } = PHOTO;
  ctx.fillStyle = '#b89a86';
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.ellipse(size / 2, size / 2, size * (ovalX + 0.015), size * (ovalY + 0.015), 0, 0, TAU);
  ctx.fill('evenodd');
}

async function toJpeg(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  for (let quality = PHOTO.quality; quality > 0.3; quality -= 0.12) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= PHOTO.maxBytes) return blob.arrayBuffer();
  }
  throw new Error('This browser could not save the photo');
}
