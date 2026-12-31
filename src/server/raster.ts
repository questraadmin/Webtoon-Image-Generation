import sharp from "sharp";
/** Drawing instructions in, picture file out. The only place that touches the image library. */
export const rasterise = (svg: string, width: number, height: number): Promise<Buffer> =>
  sharp(Buffer.from(svg), { density: 72 }).resize(width, height, { fit: "fill" }).webp({ quality: 88 }).toBuffer();
/** A handful of representative colours, most common first. */
export async function mainColours(picture: Buffer, count = 5): Promise<string[]> {
  const { data } = await sharp(picture).resize(24, 24, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 2 < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]], key = (r >> 5) << 10 | (g >> 5) << 5 | b >> 5, x = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    x.n++; x.r += r; x.g += g; x.b += b; bins.set(key, x);
  }
  const picked: [number, number, number][] = [];
  for (const { n, r, g, b } of [...bins.values()].sort((a, b) => b.n - a.n)) {
    const c: [number, number, number] = [r / n, g / n, b / n];
    if (picked.every(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 46)) picked.push(c);
    if (picked.length === count) break;
  }
  return picked.map(c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""));
}
