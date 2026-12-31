import sharp from "sharp";
import { commonColours } from "./colours.ts";
/** Drawing instructions in, picture file out. The only place that touches the image library. */
export const rasterise = (svg: string, width: number, height: number): Promise<Buffer> =>
  sharp(Buffer.from(svg), { density: 72 }).resize(width, height, { fit: "fill" }).webp({ quality: 88 }).toBuffer();
/** A handful of representative colours, most common first. */
export async function mainColours(picture: Buffer, count = 5): Promise<string[]> {
  const { data } = await sharp(picture).resize(24, 24, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  return commonColours(data, count);
}
