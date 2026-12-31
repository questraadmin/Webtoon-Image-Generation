import { planBeats, shortTitle } from "../domain/plan.ts";
import type { LookChoice } from "../domain/looks.ts";
import type { Card, CardKind, Choice, ContextItem, PartnerInfo, Proposal } from "../domain/types.ts";
import { uid } from "../domain/strip.ts";

export type PartnerInput = {
  message: string; cards: Card[]; context: ContextItem[]; story: { look: LookChoice; laidOut: boolean };
  /** The answer the creator picked, and the question it belongs to. */
  pick?: Choice | null; asked?: string;
};
/** `add` holds what the creator has just chosen or said. It goes on the board as an idea, never as canon. */
export type PartnerReply = { text: string; proposals: Proposal[]; choices?: Choice[]; ask?: string; add?: NonNullable<Choice["card"]>[]; look?: string };
export interface Partner {
  info: PartnerInfo;
  reply(input: PartnerInput): Promise<PartnerReply>;
}

const KINDS: [CardKind, RegExp][] = [
  ["scene", /\b(scene|moment|opens? (with|on))\b/i],
  ["character", /\b(character|hero(ine)?|protagonist|villain|rival|friend|mentor|enemy|sister|brother|mother|father)\b/i],
  ["style", /\b(style|colou?rs?|palette|line ?work|lighting|shading|art direction)\b/i],
  ["world", /\b(world|place|city|village|kingdom|location|lore|magic|rule|history|school|tower)\b/i],
  ["arc", /\b(arc|chapter|season|ending|plot|conflict)\b/i],
];
const LABEL: Record<CardKind, string> = { premise: "premise", character: "character", world: "world note", arc: "arc",
  scene: "scene", style: "style note", note: "note", place: "place", creature: "creature", object: "object" };

function titleFor(text: string, kind: CardKind) {
  const named = text.match(/\b(?:called|named)\s+([\p{Lu}][\p{L}'’-]*(?:\s+[\p{Lu}][\p{L}'’-]*){0,3})/u)?.[1];
  if (named) return named;
  const short = shortTitle(text.trim().replace(/^(please\s+)?(add|create|make|write|give me)\s+(an?|the)?\s*/i, ""));
  return (short.charAt(0).toUpperCase() + short.slice(1)) || `New ${LABEL[kind]}`;
}
const card = (kind: CardKind, body: string): Proposal => ({ id: uid(), state: "open", type: "card", kind, title: titleFor(body, kind), body });

/** What the story still lacks, asked one question at a time. */
function question(cards: Card[]) {
  const has = (kind: CardKind) => cards.some(c => c.kind === kind);
  if (!has("premise")) return "What is the story in one or two sentences?";
  if (!has("character")) return "Who does the reader follow, and what do they want?";
  if (!has("scene")) return "What is the first scene? Write what happens, line by line, with any dialogue in quotes.";
  if (!has("world")) return "What is one rule of this world that causes trouble?";
  if (!has("style")) return "How should the art feel: line, colour and light?";
  if (!cards.some(c => c.status === "canon")) return "Which of these ideas are settled? Mark them as canon and they become the reference for every drawing.";
  return "What does your main character know at the end of this scene that they didn’t know at the start?";
}

/** Fixed rules on this computer. It files and arranges the creator's own words and invents nothing. */
export const offlineHelper: Partner = {
  info: { id: "offline", name: "Offline helper", offline: true },
  async reply({ message, cards, context }) {
    const scene = cards.find(c => c.kind === "scene" && context.some(i => i.id === c.id));
    if (/\b(plan|break|split|turn|lay ?out|storyboard|sequence|shots?|pictures?|panels?)\b/i.test(message)) {
      const target = scene ?? cards.filter(c => c.kind === "scene").at(-1);
      const beats = target ? planBeats(target.body) : [];
      if (target && beats.length) return {
        text: `I split “${target.title}” into ${beats.length} pictures, one for each sentence, and lifted the quoted lines into bubbles. Reveals get a longer scroll before them.`,
        proposals: [{ id: uid(), state: "open", type: "sequence", title: target.title, sceneId: target.id, beats }],
      };
      return { text: target ? `“${target.title}” has no text yet. Write what happens in it, then ask me again.`
        : "There’s no scene to work from yet. Write one and I’ll split it into pictures.", proposals: [] };
    }
    const asks = /\?\s*$/.test(message);
    if (asks && !/\b(add|create|make|write)\b/i.test(message)) {
      return { text: "I can’t answer that while no AI model is connected. I can file your ideas and split scenes into pictures. " + question(cards), proposals: [] };
    }
    const kind = !cards.some(c => c.kind === "premise") ? "premise" : KINDS.find(([, test]) => test.test(message))?.[0] ?? "note";
    const next = question([...cards, { kind } as Card]);
    return { text: `I’ve written that up as a ${LABEL[kind]}. Keep it, change it or dismiss it.\n\n${next}`, proposals: [card(kind, message)] };
  },
};
