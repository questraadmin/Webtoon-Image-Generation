import { Invalid } from "../domain/strip.ts";

export const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SIDE = 16384, MAX_PIXELS = 60_000_000;

/** Read the type and size from the bytes themselves. File names and declared types are not trusted. */
export function inspectImage(b: Buffer): { mime: string; ext: string; width: number; height: number } {
  if (b.length > MAX_BYTES) throw new Invalid("That picture is over 20 MB.");
  const found = png(b) ?? jpeg(b) ?? webp(b);
  if (!found) throw new Invalid("Use a PNG, JPEG or WebP picture.");
  const { width, height } = found;
  if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new Invalid("That picture is too large. The limit is 16,384 pixels on a side and 60 megapixels.");
  }
  return found;
}
function png(b: Buffer) {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString("latin1", 12, 16) !== "IHDR") return null;
  return { mime: "image/png", ext: "png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}
function jpeg(b: Buffer) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  let turned = false;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; }
    const size = b.readUInt16BE(i + 2);
    if (marker === 0xe1) turned = exifTurned(b.subarray(i + 4, i + 2 + size));
    // Start-of-frame markers, minus the three that are not frames.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = b.readUInt16BE(i + 5), width = b.readUInt16BE(i + 7);
      return { mime: "image/jpeg", ext: "jpg", ...(turned ? { width: height, height: width } : { width, height }) };
    }
    i += 2 + size;
  }
  return null;
}
/** Phone photos are often stored sideways. Browsers turn them, so the recorded size must match. */
function exifTurned(b: Buffer) {
  try {
    if (b.toString("latin1", 0, 6) !== "Exif\0\0") return false;
    const t = b.subarray(6), little = t.toString("latin1", 0, 2) === "II";
    const u16 = (o: number) => little ? t.readUInt16LE(o) : t.readUInt16BE(o);
    const start = little ? t.readUInt32LE(4) : t.readUInt32BE(4);
    for (let n = 0; n < u16(start); n++) {
      const at = start + 2 + n * 12;
      if (u16(at) === 0x0112) return u16(at + 8) >= 5;
    }
  } catch { /* Damaged metadata is ignored. */ }
  return false;
}
function webp(b: Buffer) {
  if (b.length < 30 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return null;
  const kind = b.toString("latin1", 12, 16);
  let width = 0, height = 0;
  if (kind === "VP8X") { width = b.readUIntLE(24, 3) + 1; height = b.readUIntLE(27, 3) + 1; }
  else if (kind === "VP8L") { const n = b.readUInt32LE(21); width = (n & 0x3fff) + 1; height = (n >>> 14 & 0x3fff) + 1; }
  else if (kind === "VP8 ") { width = b.readUInt16LE(26) & 0x3fff; height = b.readUInt16LE(28) & 0x3fff; }
  else return null;
  return { mime: "image/webp", ext: "webp", width, height };
}
