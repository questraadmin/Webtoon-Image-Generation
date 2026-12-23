import { newLetter, newPanel, newSequence, type Sequence } from "./strip.ts";

export type Beat = { brief: string; says: { text: string; kind: "speech" | "thought" }[]; size: "wide" | "tall" | "small" };

/** A short title from the creator's own words that never ends on a dangling "the" or "is a". */
export function shortTitle(text: string, words = 7) {
  const first = text.split(/[.!?\n]/)[0].trim().split(/\s+/);
  let title = first.slice(0, words).join(" ");
  if (first.length > words) title = title.replace(/(\s+(that|which|who|the|a|an|of|and|or|to|in|on|with|for|is|are|was|only|her|his|its|their))+$/i, "");
  return title.replace(/[,;:]$/, "").slice(0, 80);
}
const SPEAKS = /\b(says?|said|thinks?|thought|asks?|asked|whispers?|whispered|shouts?|shouted|repl(y|ies|ied)|wonders?|murmurs?)\b/i;
const REVEAL = /\b(reveals?|revealed|suddenly|explodes?|erupts?|crash(es)?|shatters?|towering|finally|slams?|leaps?|attacks?)\b|!/i;

/** Split a written scene into picture beats with fixed rules. No model involved. */
export function planBeats(text: string, limit = 40): Beat[] {
  const sentences: string[] = [];
  for (const line of text.split(/\n+/)) {
    // Keep a quoted line in one piece, even with punctuation inside it.
    for (const part of line.match(/(?:[“"][^”"]*[”"]|[^.!?…“"])+[.!?…]*/g) ?? []) {
      if (part.trim()) sentences.push(part.trim());
    }
  }
  const beats: Beat[] = [];
  for (const sentence of sentences.slice(0, limit)) {
    const says: Beat["says"] = [];
    const brief = sentence.replace(/[“"]([^”"]+)[”"]/g, (_, quote: string) => {
      const thought = /\b(thinks?|thought|wonders?)\b/i.test(sentence);
      says.push({ text: quote.trim(), kind: thought ? "thought" : "speech" });
      return "";
    }).replace(/\s+([.,!?])/g, "$1").replace(/\s{2,}/g, " ").trim();
    // A line of dialogue alone belongs to the picture before it.
    if (says.length && beats.length && (!/\w{2,}/.test(brief) || (SPEAKS.test(brief) && brief.split(/\s+/).length <= 3))) { beats.at(-1)!.says.push(...says); continue; }
    const words = brief.split(/\s+/).length;
    beats.push({ brief: brief || "Close on the speaker", says,
      size: !beats.length ? "wide" : REVEAL.test(sentence) ? "tall" : words <= 7 ? "small" : "wide" });
  }
  return beats;
}

export function beatsToSequence(beats: Beat[], title: string, sceneId: string | null): Sequence {
  const seq = newSequence({ title, sceneId });
  for (const [i, beat] of beats.entries()) {
    const shape = { wide: { x: 0, w: 800, h: 620 }, tall: { x: 0, w: 800, h: 1180 },
      small: { x: i % 2 ? 0 : 240, w: 560, h: 460 } }[beat.size];
    // A long scroll before a reveal builds anticipation.
    const panel = newPanel({ ...shape, gap: i === 0 ? 0 : beat.size === "tall" ? 300 : 80, brief: beat.brief, alt: beat.brief.slice(0, 200) });
    seq.panels.push(panel);
    beat.says.forEach((line, n) => seq.letters.push(newLetter({ ...line, panelId: panel.id, x: n % 2 ? panel.w - 340 : 40, y: 40 + n * 160 })));
  }
  return seq;
}
