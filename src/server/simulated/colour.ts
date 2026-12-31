import type { Grade } from "../../domain/looks.ts";
type RGB = [number, number, number];
export const rgb = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as RGB;
const hex = (c: number[]) => "#" + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
/** Every colour in a picture passes through here, which is what makes one look differ from another. */
export function grader(g: Grade, palette: string[]) {
  const lead = palette[1] ?? palette[0];
  return (c: string) => {
    let v = rgb(c) as number[];
    const grey = v[0] * .3 + v[1] * .59 + v[2] * .11;
    v = v.map(x => grey + (x - grey) * g.sat).map(x => 128 + (x - 128) * g.contrast + g.light * 255);
    let out = mix(hex(v), g.tint, g.mix);
    if (lead) out = mix(out, lead, .12);
    return out;
  };
}
export type Paint = {
  g: (c: string) => string; line: string; w: number; defs: string[]; id: () => string; rand: () => number;
};
export function painter(grade: Grade, palette: string[], seed: number): Paint {
  let s = seed % 2147483646 + 1, n = 0;
  return { g: grader(grade, palette), line: grade.line, w: grade.lineWidth, defs: [], id: () => `d${n++}`, rand: () => (s = s * 16807 % 2147483647) / 2147483647 };
}
/** Two flat tones with a hard edge between them: cel shading. */
export function cel(p: Paint, color: string, angle = 0, at = .62, depth = .3) {
  const id = p.id(), base = p.g(color), shade = mix(base, p.g("#3a2350"), depth), r = angle * Math.PI / 180;
  p.defs.push(`<linearGradient id="${id}" x1="${.5 - Math.cos(r) / 2}" y1="${.5 - Math.sin(r) / 2}" x2="${.5 + Math.cos(r) / 2}" y2="${.5 + Math.sin(r) / 2}"><stop offset="${at}" stop-color="${base}"/><stop offset="${at + .015}" stop-color="${shade}"/></linearGradient>`);
  return `url(#${id})`;
}
export function fade(p: Paint, stops: [number, string, number?][], vertical = true) {
  const id = p.id();
  p.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? "" : ` stop-opacity="${a}"`}/>`).join("")}</linearGradient>`);
  return `url(#${id})`;
}
export function glow(p: Paint, color: string, x: number, y: number, r: number, a = .8) {
  const id = p.id();
  p.defs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset=".35" stop-color="${color}" stop-opacity="${a * .45}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
}
export const seedOf = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; };
