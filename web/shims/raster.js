// The browser draws the pictures here, in place of the image library the installed app uses.
import { Buffer } from "buffer/";
import { commonColours } from "../../src/server/colours.ts";
const load = blob => new Promise((ok, no) => { const url = URL.createObjectURL(blob), img = new Image(); img.onload = () => { URL.revokeObjectURL(url); ok(img); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error("The picture couldn\u2019t be drawn in this browser.")); }; img.src = url; });
const canvas = (img, w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: w < 50 }); x.drawImage(img, 0, 0, w, h); return [c, x]; };
export async function rasterise(svg, w, h) {
  const [c] = canvas(await load(new Blob([svg], { type: "image/svg+xml" })), w, h), blob = await new Promise(ok => c.toBlob(ok, "image/webp", .88));
  if (!blob) throw new Error("The picture couldn\u2019t be saved in this browser.");
  return Buffer.from(await blob.arrayBuffer());
}
export async function mainColours(picture, count = 5) {
  const [, x] = canvas(await load(new Blob([picture])), 24, 24), all = x.getImageData(0, 0, 24, 24).data;
  return commonColours(all.filter((_, i) => i % 4 < 3), count);
}
