// The Plan step: what the partner asks before anything is built, and what the answers become.
// Fixed rules on this computer. It reads the idea for what is already there and asks only about the rest.
import type { CardKind } from "./types.ts";

export const PLAN_KEYS = ["hero", "want", "world", "trouble", "look", "opening"] as const;
export type PlanKey = typeof PLAN_KEYS[number];
/** `art` names a small drawn preview, so a choice can be picked by looking. */
export type Choice = { label: string; line: string; art: string };
export type Question = { key: PlanKey; section: string; ask: string; own: string; covered: RegExp; choices: Choice[] };
export type Plan = { idea: string; answers: Partial<Record<PlanKey, string>>; skipped: PlanKey[]; done: boolean };

export const QUESTIONS: Question[] = [
  { key: "hero", section: "Main character", ask: "Who does the reader follow, and what are they like?", own: "Describe them in your own words",
    covered: /\b(named|called)\s+\p{Lu}/u, choices: [
      { label: "Careful and stubborn", line: "Thinks before acting, then refuses to give up", art: "face-1" },
      { label: "Loud and kind", line: "Says too much, means all of it, helps anyway", art: "face-2" },
      { label: "Quiet and watchful", line: "Notices what everyone else walks past", art: "face-3" }] },
  { key: "want", section: "What they want", ask: "What do they want more than anything?", own: "Something else they want",
    covered: /\b(wants?|needs?|must|has to|tr(y|ies|ying) to|dreams? of|search(es|ing)?|looking for|in order to|so (she|he|they) can)\b/i, choices: [
      { label: "To find someone", line: "A person who left, was taken, or never came back", art: "want-1" },
      { label: "To keep something safe", line: "A place, a secret or a person only they can protect", art: "want-2" },
      { label: "To prove themselves", line: "To be seen for what they can really do", art: "want-3" }] },
  { key: "world", section: "The world", ask: "Where does it happen?", own: "Describe the place",
    covered: /\b(town|city|village|island|school|kingdom|harbou?r|station|forest|ship|planet|country|street|tower|shop|market|desert|mountains?|castle|farm|space|ocean)\b/i, choices: [
      { label: "A small town", line: "Everyone knows everyone, and nothing stays hidden for long", art: "place-1" },
      { label: "A big city", line: "Crowded, bright and easy to disappear in", art: "place-2" },
      { label: "Somewhere invented", line: "A place with its own rules, which you will make up", art: "place-3" }] },
  { key: "trouble", section: "What stands in the way", ask: "What makes it hard?", own: "Another kind of trouble",
    covered: /\b(but|until|unless|except|curse[ds]?|secret|enemy|rival|hunted|forbidden|lost|never|only one|no one|nobody)\b/i, choices: [
      { label: "Someone wants the opposite", line: "A rival, a family member or an old friend", art: "trouble-1" },
      { label: "A rule that cannot be broken", line: "A law, a promise or the way the world works", art: "trouble-2" },
      { label: "Time is running out", line: "A deadline that gets closer every chapter", art: "trouble-3" }] },
  { key: "look", section: "Look and feel", ask: "How should the pages look?", own: "Describe the art in your own words",
    covered: /\b(style|colou?rs?|palette|ink(ed)?|line ?work|pastel|watercolou?r|black and white|monochrome|shading|sketchy)\b/i, choices: [
      { label: "Clean line, flat colour", line: "Crisp outlines, bright simple colours, easy to read on a phone", art: "look-1" },
      { label: "Thick ink, grey wash", line: "Heavy black lines, soft greys, one accent colour", art: "look-2" },
      { label: "Soft pencil, pastel", line: "Loose lines, gentle colour, lots of light", art: "look-3" }] },
  { key: "opening", section: "Chapter 1", ask: "How should chapter 1 open?", own: "Describe the first moment",
    covered: /\b(opens? (with|on)|first scene|chapter (one|1)|starts? with|begins? (with|when))\b/i, choices: [
      { label: "In the middle of the action", line: "Something is already going wrong. Explain later", art: "open-1" },
      { label: "A quiet ordinary day", line: "Show normal life, then break it", art: "open-2" },
      { label: "At the end, then back", line: "One picture of where it all leads, then the start", art: "open-3" }] },
];
const question = (key: PlanKey) => QUESTIONS.find(q => q.key === key)!;

/** A long, detailed idea has earned fewer questions. */
const words = (idea: string) => idea.trim().split(/\s+/).filter(Boolean).length;
/** The questions this idea still needs, in order. A detailed idea gets fewer. */
export function asks(idea: string): PlanKey[] {
  const open = QUESTIONS.filter(q => !q.covered.test(idea)).map(q => q.key);
  // Past sixty words the creator has clearly thought it through: only how it looks and how it opens.
  return words(idea) >= 60 ? open.filter(k => k === "look" || k === "opening") : open;
}
export const newPlan = (idea: string): Plan => ({ idea, answers: {}, skipped: [], done: false });
/** The next question that has neither an answer nor a skip. */
export function nextQuestion(plan: Plan): Question | null {
  const key = asks(plan.idea).find(k => plan.answers[k] === undefined && !plan.skipped.includes(k));
  return key ? question(key) : null;
}
export const planProgress = (plan: Plan) => { const all = asks(plan.idea); return { total: all.length, done: all.filter(k => plan.answers[k] !== undefined || plan.skipped.includes(k)).length }; };

type Made = { key: string; kind: CardKind; title: string; body: string; x: number; y: number };
/** The board the answers become. Only what the creator typed or chose goes in. */
export function buildPlan(plan: Plan): { cards: Made[]; links: [string, string, string][]; zones: { label: string; x: number; y: number; w: number; h: number }[] } {
  const a = plan.answers, cards: Made[] = [{ key: "premise", kind: "premise", title: "Premise", body: plan.idea, x: 330, y: 40 }], links: [string, string, string][] = [];
  if (a.hero || a.want) cards.push({ key: "hero", kind: "character", title: "Main character", body: [a.hero, a.want && `Wants: ${a.want}`].filter(Boolean).join("\n"), x: 20, y: 250 });
  if (a.trouble) cards.push({ key: "trouble", kind: "arc", title: "What stands in the way", body: a.trouble, x: 20, y: 480 });
  if (a.opening) cards.push({ key: "opening", kind: "scene", title: "Opening scene", body: a.opening, x: 330, y: 290 });
  if (a.world) cards.push({ key: "world", kind: "world", title: "The world", body: a.world, x: 640, y: 250 });
  if (a.look) cards.push({ key: "look", kind: "style", title: "Look and feel", body: a.look, x: 640, y: 480 });
  const has = (k: string) => cards.some(c => c.key === k);
  if (has("hero") && has("opening")) links.push(["hero", "opening", "opens here"]);
  if (has("trouble") && has("hero")) links.push(["trouble", "hero", "in the way"]);
  if (has("world") && has("opening")) links.push(["opening", "world", "set here"]);
  return { cards, links, zones: has("opening") ? [{ label: "Chapter 1", x: 306, y: 236, w: 300, h: 210 }] : [] };
}
