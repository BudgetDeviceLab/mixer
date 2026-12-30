/** Checks that uploaded face photos are what they claim to be. */
import { EXPRESSIONS, PHOTO, type Expression } from '../shared/look.ts';

export type Photos = Record<Expression, Buffer>;

/** Accepts exactly three small, square JPEGs. Anything else is null. */
export function parsePhotos(raw: unknown): Photos | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const given = raw as Record<string, unknown>;
  for (const e of EXPRESSIONS) {
    const photo = given[e];
    if (!Buffer.isBuffer(photo) || photo.length > PHOTO.maxBytes) return null;
    // A tiny file can claim to be an enormous picture and choke every phone.
    const size = jpegSize(photo);
    if (size?.width !== PHOTO.size || size.height !== PHOTO.size) return null;
  }
  return { happy: given.happy, angry: given.angry, shocked: given.shocked } as Photos;
}

/** Reads a JPEG's dimensions from its header. */
export function jpegSize(b: Buffer): { width: number; height: number } | null {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 9 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    // "Start of frame" markers, leaving out three that mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    const length = b.readUInt16BE(i + 2);
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}
