import { parseDirection, type Direction } from "./direction.ts";

// The editable chapter. Pictures, lettering and spacing stay separate objects;
// the editor, the reader and the exporter all lay them out with this file.

export const STRIP_WIDTH = 800;
/** How far a foreground figure can rise out of its frame, as a share of the frame’s height. */
export const LIFT = .3;

export type Crop = { zoom: number; x: number; y: number };
export type FxKind = "none" | "speed" | "focus" | "fade-top" | "fade-bottom" | "darken";
export type Panel = {
  id: string;
  x: number; w: number; h: number;
  /** Space before this picture. Negative values overlap the one above. */
  gap: number;
  brief: string;
  alt: string;
  assetId: string | null;
  /** The take in use. Until a real picture exists it is a plain grey block. */
  takeId: string | null;
  tone: number;
  /** True once the creator has accepted the picture that is on the strip. */
  approved: boolean;
  crop: Crop;
  radius: number;
  border: number;
  fx: FxKind;
  fxAmount: number;
  locked: boolean;
  /** The figure on its own layer, so it can rise out of the frame. */
  breakout: { backId: string; frontId: string } | null;
  /** Staging the creator settled on for this picture. */
  direction: Direction | null;
};
export type LetterKind = "speech" | "thought" | "narration" | "sfx";
export type Letter = {
  id: string;
  kind: LetterKind;
  text: string;
  /** Lettering is anchored to a picture, so it follows when spacing changes. */
  panelId: string | null;
  x: number; y: number; w: number;
  size: number;
  tone: "light" | "dark";
  align: "left" | "center";
  rotate: number;
  tail: { x: number; y: number } | null;
};
export type Sequence = {
  id: string;
  title: string;
  sceneId: string | null;
  background: string;
  /** Empty space after the last picture. */
  end: number;
  panels: Panel[];
  letters: Letter[];
};
export type Strip = { v: 1; sequences: Sequence[] };

export type Box = { x: number; y: number; w: number; h: number };
export type SequenceLayout = { y: number; h: number; panels: Record<string, Box> };
export type StripLayout = { height: number; sequences: Record<string, SequenceLayout> };

export const TONES = ["#3a3b41", "#4a4b52", "#5a5b63", "#44454b", "#6a6b73"];

export const uid = () => globalThis.crypto.randomUUID();
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function newPanel(over: Partial<Panel> = {}): Panel {
  return {
    id: uid(), x: 0, w: STRIP_WIDTH, h: 900, gap: 60, brief: "", alt: "", assetId: null, takeId: null, tone: 0, approved: false,
    crop: { zoom: 1, x: .5, y: .5 }, radius: 0, border: 0, fx: "none", fxAmount: .5, locked: false, breakout: null, direction: null, ...over,
  };
}
export function newLetter(over: Partial<Letter> = {}): Letter {
  const kind = over.kind ?? "speech";
  return {
    id: uid(), kind, text: "", panelId: null, x: 80, y: 60, w: kind === "narration" ? 420 : 300,
    size: kind === "sfx" ? 110 : 30, tone: kind === "narration" ? "dark" : "light", align: "center", rotate: 0,
    tail: kind === "speech" || kind === "thought" ? { x: 170, y: 130 } : null, ...over,
  };
}
export function newSequence(over: Partial<Sequence> = {}): Sequence {
  return { id: uid(), title: "New sequence", sceneId: null, background: "#ffffff", end: 120, panels: [], letters: [], ...over };
}
export const emptyStrip = (): Strip => ({ v: 1, sequences: [] });

export function layoutSequence(seq: Sequence): Omit<SequenceLayout, "y"> {
  let cursor = 0;
  const panels: Record<string, Box> = {};
  for (const p of seq.panels) {
    const y = Math.max(0, cursor + p.gap);
    panels[p.id] = { x: p.x, y, w: p.w, h: p.h };
    // A picture set beside a taller one must not pull the next one upwards.
    cursor = Math.max(cursor, y + p.h);
  }
  return { panels, h: Math.max(240, cursor + seq.end) };
}

export function layoutStrip(strip: Strip): StripLayout {
  let y = 0;
  const sequences: StripLayout["sequences"] = {};
  for (const seq of strip.sequences) {
    const { panels, h } = layoutSequence(seq);
    sequences[seq.id] = { y, h, panels };
    y += h;
  }
  return { height: y, sequences };
}

export function letterOrigin(letter: Letter, panels: Record<string, Box>) {
  const anchor = letter.panelId ? panels[letter.panelId] : undefined;
  return { x: letter.x + (anchor?.x ?? 0), y: letter.y + (anchor?.y ?? 0) };
}

/** Which part of a picture shows inside its frame ("cover", then zoom and slide). */
export function cropRect(srcW: number, srcH: number, w: number, h: number, crop: Crop): Box {
  const scale = Math.max(w / srcW, h / srcH) * crop.zoom;
  const sw = w / scale, sh = h / scale;
  return { x: (srcW - sw) * crop.x, y: (srcH - sh) * crop.y, w: sw, h: sh };
}

/**
 * Cut a strip into export slices no taller than `max`. Prefer the lowest cut
 * that misses every picture and bubble; cut through art only when there is none.
 */
export function sliceStrip(height: number, max: number, busy: { y: number; h: number }[]) {
  const cuts: { y: number; h: number; clean: boolean }[] = [];
  let top = 0;
  while (top < height) {
    if (height - top <= max) { cuts.push({ y: top, h: height - top, clean: true }); break; }
    const limit = top + max;
    const hits = (y: number) => busy.some(b => b.y < y && y < b.y + b.h);
    const options = [limit, ...busy.flatMap(b => [b.y, b.y + b.h])]
      .map(Math.floor).filter(y => y > top + max * .35 && y <= limit && !hits(y));
    const cut = options.length ? Math.max(...options) : limit;
    cuts.push({ y: top, h: cut - top, clean: options.length > 0 });
    top = cut;
  }
  return cuts;
}

export function mapSequence(strip: Strip, id: string, change: (s: Sequence) => Sequence): Strip {
  return { ...strip, sequences: strip.sequences.map(s => s.id === id ? change(s) : s) };
}
export function findPanel(strip: Strip, id: string) {
  for (const sequence of strip.sequences) {
    const index = sequence.panels.findIndex(p => p.id === id);
    if (index >= 0) return { sequence, index, panel: sequence.panels[index] };
  }
  return null;
}
export function mapPanel(strip: Strip, id: string, change: (p: Panel) => Panel): Strip {
  return { ...strip, sequences: strip.sequences.map(s => s.panels.some(p => p.id === id)
    ? { ...s, panels: s.panels.map(p => p.id === id ? change(p) : p) } : s) };
}
export function mapLetter(strip: Strip, id: string, change: (l: Letter) => Letter): Strip {
  return { ...strip, sequences: strip.sequences.map(s => s.letters.some(l => l.id === id)
    ? { ...s, letters: s.letters.map(l => l.id === id ? change(l) : l) } : s) };
}

/** Move one picture without shifting the others: the next gap absorbs the change. */
export function movePanel(strip: Strip, id: string, dx: number, dy: number): Strip {
  return { ...strip, sequences: strip.sequences.map(s => {
    const i = s.panels.findIndex(p => p.id === id);
    if (i < 0) return s;
    const before = layoutSequence(s).panels;
    const p = s.panels[i];
    const x = Math.round(clamp(p.x + dx, 60 - p.w, STRIP_WIDTH - 60));
    const shift = Math.max(dy, -before[id].y);
    const panels = s.panels.slice();
    panels[i] = { ...p, x, gap: Math.round(p.gap + shift) };
    const next = panels[i + 1];
    if (next) {
      const interim = layoutSequence({ ...s, panels }).panels;
      panels[i + 1] = { ...next, gap: Math.round(next.gap + before[next.id].y - interim[next.id].y) };
    }
    return { ...s, panels };
  }) };
}
export function reorderPanel(strip: Strip, id: string, by: -1 | 1): Strip {
  return { ...strip, sequences: strip.sequences.map(s => {
    const i = s.panels.findIndex(p => p.id === id), j = i + by;
    if (i < 0 || j < 0 || j >= s.panels.length) return s;
    const panels = s.panels.slice();
    // Spacing belongs to the position, so the rhythm of the page is kept.
    [panels[i], panels[j]] = [{ ...panels[j], gap: panels[i].gap }, { ...panels[i], gap: panels[j].gap }];
    return { ...s, panels };
  }) };
}
export function removePanel(strip: Strip, id: string): Strip {
  return { ...strip, sequences: strip.sequences.map(s => s.panels.some(p => p.id === id) ? {
    ...s, panels: s.panels.filter(p => p.id !== id), letters: s.letters.filter(l => l.panelId !== id),
  } : s) };
}
export function duplicatePanel(strip: Strip, id: string): { strip: Strip; id: string } {
  const copyId = uid();
  return { id: copyId, strip: { ...strip, sequences: strip.sequences.map(s => {
    const i = s.panels.findIndex(p => p.id === id);
    if (i < 0) return s;
    const panels = s.panels.slice();
    panels.splice(i + 1, 0, { ...panels[i], id: copyId, gap: Math.max(24, panels[i].gap), locked: false });
    return { ...s, panels, letters: [...s.letters,
      ...s.letters.filter(l => l.panelId === id).map(l => ({ ...l, id: uid(), panelId: copyId }))] };
  }) } };
}
/** Put a picture next to the one above it, each taking half of the width. */
export function setBeside(strip: Strip, id: string): Strip {
  return { ...strip, sequences: strip.sequences.map(s => {
    const i = s.panels.findIndex(p => p.id === id);
    if (i < 1) return s;
    const panels = s.panels.slice(), half = (STRIP_WIDTH - 16) / 2, h = panels[i - 1].h;
    panels[i - 1] = { ...panels[i - 1], x: 0, w: half };
    panels[i] = { ...panels[i], x: half + 16, w: half, h, gap: -h };
    return { ...s, panels };
  }) };
}

// ---- Validation at the server boundary ------------------------------------
export class Invalid extends Error {}
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Invalid("Expected an object");
  return v as Raw;
};
const list = (v: unknown, max: number): unknown[] => {
  if (!Array.isArray(v) || v.length > max) throw new Invalid("List is missing or too long");
  return v;
};
const num = (v: unknown, low: number, high: number) => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Invalid("Expected a number");
  return clamp(v, low, high);
};
const str = (v: unknown, max: number) => {
  if (typeof v !== "string" || v.length > max) throw new Invalid("Text is missing or too long");
  return v;
};
const id = (v: unknown) => {
  if (typeof v !== "string" || !/^[\w-]{1,64}$/.test(v)) throw new Invalid("Bad id");
  return v;
};
const idOrNull = (v: unknown) => v === null ? null : id(v);
const pick = <T extends string>(v: unknown, values: readonly T[]): T => {
  if (!values.includes(v as T)) throw new Invalid("Unknown option");
  return v as T;
};

export function parseStrip(value: unknown): Strip {
  const seen = new Set<string>();
  const fresh = (v: unknown) => {
    const key = id(v);
    if (seen.has(key)) throw new Invalid("Repeated id");
    seen.add(key);
    return key;
  };
  return { v: 1, sequences: list(obj(value).sequences, 200).map(rawSeq => {
    const s = obj(rawSeq);
    const panels = list(s.panels, 300).map((rawPanel): Panel => {
      const p = obj(rawPanel), c = obj(p.crop);
      return {
        id: fresh(p.id), x: num(p.x, -4000, 4000), w: num(p.w, 40, 4000), h: num(p.h, 40, 20000),
        gap: num(p.gap, -20000, 20000), brief: str(p.brief, 4000), alt: str(p.alt, 1000),
        assetId: idOrNull(p.assetId), takeId: idOrNull(p.takeId), tone: Math.round(num(p.tone, 0, 4)), approved: p.approved === true,
        crop: { zoom: num(c.zoom, 1, 8), x: num(c.x, 0, 1), y: num(c.y, 0, 1) },
        radius: num(p.radius, 0, 400), border: num(p.border, 0, 40),
        fx: pick(p.fx, ["none", "speed", "focus", "fade-top", "fade-bottom", "darken"]),
        fxAmount: num(p.fxAmount, 0, 1), locked: p.locked === true,
        // Both arrived later, so older chapters are read as not having them.
        breakout: p.breakout ? { backId: id(obj(p.breakout).backId), frontId: id(obj(p.breakout).frontId) } : null, direction: parseDirection(p.direction),
      };
    });
    const ids = new Set(panels.map(p => p.id));
    const background = str(s.background, 9);
    if (!/^#[0-9a-f]{6}$/i.test(background)) throw new Invalid("Bad colour");
    return {
      id: fresh(s.id), title: str(s.title, 200), sceneId: idOrNull(s.sceneId), background,
      end: num(s.end, 0, 20000), panels,
      letters: list(s.letters, 600).map((rawLetter): Letter => {
        const l = obj(rawLetter), panelId = idOrNull(l.panelId);
        const tail = l.tail === null ? null : obj(l.tail);
        return {
          id: fresh(l.id), kind: pick(l.kind, ["speech", "thought", "narration", "sfx"]), text: str(l.text, 2000),
          panelId: panelId && ids.has(panelId) ? panelId : null,
          x: num(l.x, -20000, 20000), y: num(l.y, -20000, 60000), w: num(l.w, 40, 1600), size: num(l.size, 8, 600),
          tone: pick(l.tone, ["light", "dark"]), align: pick(l.align, ["left", "center"]), rotate: num(l.rotate, -180, 180),
          tail: tail && { x: num(tail.x, -4000, 4000), y: num(tail.y, -4000, 4000) },
        };
      }),
    };
  }) };
}
export const stripAssetIds = (strip: Strip) =>
  strip.sequences.flatMap(s => s.panels.flatMap(p => [...(p.assetId ? [p.assetId] : []), ...(p.breakout ? [p.breakout.backId, p.breakout.frontId] : [])]));
