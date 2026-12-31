import { cropRect, LIFT, letterOrigin, TONES, type FxKind, type Letter, type Panel, type Sequence, type SequenceLayout } from "../domain/strip.ts";

// Lettering and effects are painted by the same code in the editor, the reader
// and the export, so what you arrange is what comes out.
const FACE = { speech: "700 SIZEpx 'Comic Neue'", thought: "700 SIZEpx 'Comic Neue'", narration: "500 SIZEpx 'Inter Variable'", sfx: "400 SIZEpx 'Bangers'" };
const FALLBACK = ", 'Noto Sans CJK JP', 'Yu Gothic', 'Malgun Gothic', sans-serif";
type Ctx = CanvasRenderingContext2D;
const font = (l: Letter) => FACE[l.kind].replace("SIZE", String(l.size)) + FALLBACK;
export const loadFonts = () => Promise.all(Object.values(FACE).map(f => document.fonts.load(f.replace("SIZE", "20"), "Aa"))).then(() => {});

let ruler: Ctx | null = null;
export function measure(l: Letter) {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = font(l);
  const pad = l.kind === "sfx" ? 8 : l.kind === "narration" ? Math.round(l.size * .7) : Math.round(l.size * .95), room = Math.max(20, l.w - pad * 2), lines: string[] = [];
  for (const paragraph of (l.text || " ").split("\n")) {
    let line = "";
    for (let word of paragraph.match(/\s*\S+/g) ?? [""]) {
      if (line && ruler.measureText(line + word).width > room) { lines.push(line); line = ""; word = word.trimStart(); }
      while (ruler.measureText(line + word).width > room && word.length > 1) { // Long words and scripts without spaces
        let n = word.length;
        while (n > 1 && ruler.measureText(word.slice(0, n)).width > room) n--;
        lines.push(word.slice(0, n)); word = word.slice(n);
      }
      line += word;
    }
    lines.push(line);
  }
  const step = Math.round(l.size * (l.kind === "sfx" ? 1 : 1.24));
  return { lines, step, pad, w: l.w, h: lines.length * step + pad * (l.kind === "sfx" ? 2 : 1.5) };
}
/** Everything the lettering covers, tail and tilt included, relative to its own corner. */
export function letterBounds(l: Letter) {
  const { w, h } = measure(l), spin = l.rotate ? Math.hypot(w, h) / 2 - Math.min(w, h) / 2 : 0, m = 14 + spin;
  const left = Math.min(0, l.tail?.x ?? 0) - m, top = Math.min(0, l.tail?.y ?? 0) - m;
  return { left, top, w: Math.max(w, l.tail?.x ?? 0) + m - left, h: Math.max(h, l.tail?.y ?? 0) + m - top, boxW: w, boxH: h };
}
export function paintLetter(ctx: Ctx, l: Letter) {
  const { lines, step, pad, w, h } = measure(l), paper = l.tone === "light" ? "#ffffff" : "#141416", ink = l.tone === "light" ? "#111113" : "#ffffff";
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.rotate(l.rotate * Math.PI / 180); ctx.translate(-w / 2, -h / 2);
  const shape = new Path2D();
  if (l.kind === "narration") shape.rect(0, 0, w, h); else if (l.kind !== "sfx") shape.roundRect(0, 0, w, h, Math.min(h / 2, l.size * 2.2));
  if (l.tail && l.kind === "speech") {
    const dx = l.tail.x - w / 2, dy = l.tail.y - h / 2, d = Math.hypot(dx, dy) || 1, half = Math.min(18, w / 6), nx = -dy / d * half, ny = dx / d * half;
    // Same winding as the bubble, so the two merge instead of cancelling out.
    shape.moveTo(w / 2 - nx, h / 2 - ny); shape.lineTo(l.tail.x, l.tail.y); shape.lineTo(w / 2 + nx, h / 2 + ny); shape.closePath();
  }
  if (l.tail && l.kind === "thought") for (const [at, r] of [[1, 6], [.86, 10]] as const) {
    const x = w / 2 + (l.tail.x - w / 2) * at, y = h / 2 + (l.tail.y - h / 2) * at;
    shape.moveTo(x + r, y); shape.arc(x, y, r, 0, Math.PI * 2);
  }
  if (l.kind !== "sfx") {
    // Outline first, then fill, so the tail and the bubble join without a seam.
    if (l.kind === "speech") { ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.strokeStyle = l.tone === "light" ? "#111113" : "#ffffff"; ctx.stroke(shape); }
    if (l.kind === "thought") { ctx.lineWidth = 4; ctx.setLineDash([2, 9]); ctx.lineCap = "round"; ctx.strokeStyle = ink; ctx.stroke(shape); ctx.setLineDash([]); }
    ctx.fillStyle = paper; ctx.fill(shape, "nonzero");
  }
  ctx.font = font(l); ctx.textBaseline = "middle"; ctx.textAlign = l.align; ctx.lineJoin = "round";
  lines.forEach((line, i) => {
    const x = l.align === "center" ? w / 2 : pad, y = pad * (l.kind === "sfx" ? 1 : .75) + step * (i + .5) + l.size * .04;
    if (l.kind === "sfx") { ctx.lineWidth = l.size * .16; ctx.strokeStyle = l.tone === "light" ? "#111113" : "#ffffff"; ctx.strokeText(line, x, y); ctx.fillStyle = paper; }
    else ctx.fillStyle = ink;
    ctx.fillText(line, x, y);
  });
  ctx.restore();
}
export function paintFx(ctx: Ctx, w: number, h: number, kind: FxKind, amount: number) {
  if (kind === "none") return;
  let seed = 7;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  if (kind === "darken") { ctx.fillStyle = `rgba(0,0,0,${amount * .85})`; ctx.fillRect(0, 0, w, h); }
  if (kind === "fade-top" || kind === "fade-bottom") {
    const size = h * (.15 + amount * .7), top = kind === "fade-top", g = ctx.createLinearGradient(0, top ? 0 : h, 0, top ? size : h - size);
    g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  if (kind === "speed") for (let i = 0; i < 20 + amount * 90; i++) {
    const y = rand() * h, len = w * (.25 + rand() * .75), x = rand() * (w * 1.2 - len), t = 1 + rand() * 4;
    ctx.fillStyle = `rgba(255,255,255,${.25 + rand() * .6})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - t); ctx.lineTo(x + len, y + t); ctx.fill();
  }
  if (kind === "focus") for (let i = 0; i < 60 + amount * 140; i++) {
    const a = rand() * Math.PI * 2, far = Math.hypot(w, h), near = Math.min(w, h) * (.62 - amount * .25 + rand() * .22), s = .004 + rand() * .014;
    ctx.fillStyle = "rgba(10,10,12,.85)"; ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * near, h / 2 + Math.sin(a) * near);
    ctx.lineTo(w / 2 + Math.cos(a - s) * far, h / 2 + Math.sin(a - s) * far); ctx.lineTo(w / 2 + Math.cos(a + s) * far, h / 2 + Math.sin(a + s) * far); ctx.fill();
  }
  ctx.restore();
}
export function paintPanel(ctx: Ctx, p: Panel, image: HTMLImageElement | null, front: HTMLImageElement | null = null) {
  ctx.save();
  const frame = new Path2D(); frame.roundRect(0, 0, p.w, p.h, p.radius);
  ctx.save(); ctx.clip(frame);
  if (image) { const r = cropRect(image.naturalWidth, image.naturalHeight, p.w, p.h, p.crop); ctx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, p.w, p.h); }
  else { ctx.fillStyle = TONES[p.tone]; ctx.fillRect(0, 0, p.w, p.h); }
  paintFx(ctx, p.w, p.h, p.fx, p.fxAmount);
  if (p.border) { ctx.lineWidth = p.border * 2; ctx.strokeStyle = "#111113"; ctx.stroke(frame); }
  ctx.restore(); ctx.restore();
  if (front && image) {
    // Same placement as on screen: the figure lines up with its background and may rise above the frame.
    const k = Math.max(p.w / image.naturalWidth, p.h / image.naturalHeight) * p.crop.zoom, w = image.naturalWidth * k, h = image.naturalHeight * k;
    ctx.save(); ctx.beginPath(); ctx.rect(0, -p.h * .6, p.w, p.h * 1.6); ctx.clip();
    ctx.drawImage(front, (p.w - w) * p.crop.x, (p.h - h) * p.crop.y - h * LIFT, w, h * (1 + LIFT)); ctx.restore();
  }
}
export function paintSequence(ctx: Ctx, seq: Sequence, layout: SequenceLayout, width: number, images: Map<string, HTMLImageElement>) {
  ctx.save(); ctx.translate(0, layout.y); ctx.beginPath(); ctx.rect(0, 0, width, layout.h); ctx.fillStyle = seq.background; ctx.fill();
  for (const p of seq.panels) { const b = layout.panels[p.id]; ctx.save(); ctx.translate(b.x, b.y); const front = p.breakout && images.get(p.breakout.frontId); paintPanel(ctx, p, (front && images.get(p.breakout!.backId)) || (p.assetId ? images.get(p.assetId) ?? null : null), front ?? null); ctx.restore(); }
  ctx.restore();
}
export function paintLetters(ctx: Ctx, seq: Sequence, layout: SequenceLayout) {
  for (const l of seq.letters) { const o = letterOrigin(l, layout.panels); ctx.save(); ctx.translate(o.x, layout.y + o.y); paintLetter(ctx, l); ctx.restore(); }
}
