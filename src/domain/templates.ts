import { newPanel, STRIP_WIDTH, type Panel, type Sequence } from "./strip.ts";

// Ready-made arrangements. They only set size, place and spacing, so a picture
// can be moved out of one afterwards like any other.
export type Slot = Pick<Panel, "x" | "w" | "h" | "gap">;
export type Template = { id: string; name: string; use: string; slots: Slot[] };
const W = STRIP_WIDTH, full = (h: number, gap = 80): Slot => ({ x: 0, w: W, h, gap });
export const TEMPLATES: Template[] = [
  { id: "full", name: "One wide", use: "Set the scene", slots: [full(620, 0)] },
  { id: "reveal", name: "Tall reveal", use: "A big moment, after a wait", slots: [full(1200, 300)] },
  { id: "pair", name: "Side by side", use: "Two people, one moment", slots: [{ x: 0, w: 392, h: 560, gap: 80 }, { x: 408, w: 392, h: 560, gap: -560 }] },
  { id: "steps", name: "Down the steps", use: "Movement across the page", slots: [{ x: 0, w: 520, h: 420, gap: 80 }, { x: 140, w: 520, h: 420, gap: -60 }, { x: 280, w: 520, h: 420, gap: -60 }] },
  { id: "beats", name: "Three beats", use: "Quick cuts, getting faster", slots: [full(360), full(260, 24), full(180, 16)] },
  { id: "anchor", name: "Big, then two", use: "Action and reaction", slots: [full(760), { x: 0, w: 392, h: 420, gap: 16 }, { x: 408, w: 392, h: 420, gap: -420 }] },
  { id: "strip", name: "Thin strip", use: "Just the eyes, or a held breath", slots: [full(240, 120)] },
  { id: "drift", name: "Slow drift", use: "Quiet, with room to breathe", slots: [{ x: 240, w: 560, h: 480, gap: 160 }, { x: 0, w: 560, h: 480, gap: 220 }] },
];
export const templatePanels = (t: Template) => t.slots.map(s => newPanel(s));
/** Lay the pictures from `from` onwards out like the template. Locked ones stay as they are, and nothing is added or lost. */
export function arrange(seq: Sequence, from: number, t: Template): Sequence {
  return { ...seq, panels: seq.panels.map((p, i) => { const s = t.slots[i - from]; return !s || p.locked ? p : { ...p, ...s, gap: i === 0 ? 0 : s.gap, breakout: p.breakout }; }) };
}
