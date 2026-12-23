import { shortTitle } from "./plan.ts";
import type { Card, CardKind, Link } from "./types.ts";

/**
 * Questions that turn a blank card into something to answer. Fixed text, no model involved.
 * This is starter wording: rewrite or extend any list freely, the app only needs one string per question.
 */
export const SPARKS: Record<CardKind, readonly string[]> = {
  premise: [
    "What is the one image you can’t stop thinking about?",
    "Who wants something, and what stands in the way?",
    "What would a reader tell a friend this story is about?",
    "What changes for good by the last page?",
    "What is strange about this world that everyone in it finds normal?",
    "Where does it start: the day everything is ordinary, or the day it breaks?",
  ],
  character: [
    "What do they want that they would never say out loud?",
    "What are they good at, and what does it cost them?",
    "What do people get wrong about them at first sight?",
    "What would make them walk away from everything?",
    "What do they always carry, and why?",
    "How do they stand when they think nobody is watching?",
    "Who do they owe, and who owes them?",
    "What is the lie they tell themselves?",
  ],
  scene: [
    "Where are we, and what is the first thing the reader sees?",
    "What does the main character notice that nobody else does?",
    "What is said, and what is left unsaid?",
    "What is different when the scene ends?",
    "What should the reader wait for, one scroll longer than is comfortable?",
    "Which single picture would you draw if you could only draw one?",
    "What goes wrong?",
  ],
  world: [
    "What does this place sound and smell like at night?",
    "What is forbidden here, and who breaks the rule anyway?",
    "What happened here long ago that people still argue about?",
    "Who holds power, and what are they afraid of?",
    "What does an ordinary morning look like?",
    "Where would a stranger get lost first?",
  ],
  arc: [
    "Where does this stretch of story begin, and where must it end?",
    "What does the main character believe now that will be proven wrong?",
    "What is the point of no return?",
    "What question should the reader be asking by the end of the chapter?",
    "What is lost so that something else can be won?",
  ],
  style: [
    "Is the line clean and thin, or rough and heavy?",
    "Which three colours carry the mood?",
    "Where does the light come from in the moments that matter?",
    "How much empty space do you leave around a quiet moment?",
    "What should a reader recognise as yours from one picture alone?",
  ],
  note: [
    "What are you unsure about?",
    "What would be fun to draw, even if it doesn’t fit yet?",
    "What did you cut that you might want back?",
    "What should future you remember about today’s idea?",
  ],
};

/** The question after this one, wrapping around. `from` is the index showing now, or -1 for none. */
export const nextSpark = (kind: CardKind, from: number) => (from + 1) % SPARKS[kind].length;

/** Put a question into the writing so the creator answers underneath it. Never adds the same question twice. */
export function askInBody(body: string, question: string) {
  if (body.includes(question)) return body;
  const trimmed = body.replace(/\s+$/, "");
  return (trimmed ? trimmed + "\n\n" : "") + question + "\n";
}

/** Turn one jotted line into a card. "Rin: a night courier" names the card; anything else gets a short title from its own words. */
export function splitCapture(text: string, kind: CardKind): { title: string; body: string } {
  const clean = text.trim().replace(/[ \t]+/g, " ");
  const named = kind === "scene" || kind === "premise" ? null : clean.match(/^([^:,\n–—-]{1,40}?)\s*(?::|,|\s[–—-]\s)\s*(\S[\s\S]*)$/);
  if (named) return { title: named[1].trim(), body: named[2].trim() };
  const title = shortTitle(clean) || clean.slice(0, 80);
  // A premise is its sentence; the title is only a label.
  if (kind === "premise") return { title: "Premise", body: clean };
  return { title, body: title === clean.replace(/[.!?]$/, "") ? "" : clean };
}

export type Step = { id: string; text: string; action: string } & (
  { do: "add"; kind: CardKind } | { do: "open"; cardId: string; ask?: string } | { do: "split"; cardId: string } | { do: "workshop" });

/** One useful thing to do next, from what the story already has. Fixed rules, no model involved. */
export function nextSteps(cards: Card[], links: Link[], scenesInChapter: string[]): Step[] {
  const of = (kind: CardKind) => cards.filter(c => c.kind === kind), steps: Step[] = [];
  const people = of("character"), scenes = of("scene"), places = of("world");
  const linked = (id: string) => links.some(l => l.fromId === id || l.toId === id);
  const thin = (c: Card) => c.body.trim().split(/\s+/).filter(Boolean).length < 8;
  if (!of("premise").length) steps.push({ id: "premise", do: "add", kind: "premise", text: "Say what this story is about in a line or two.", action: "Write the premise" });
  if (!people.length) steps.push({ id: "character", do: "add", kind: "character", text: "Every story needs someone to follow.", action: "Add a character" });
  const sketchy = people.find(thin);
  if (sketchy) steps.push({ id: "deepen-" + sketchy.id, do: "open", cardId: sketchy.id, ask: SPARKS.character[0], text: `${sketchy.title} is still a sketch. ${SPARKS.character[0]}`, action: `Work on ${sketchy.title}` });
  if (people.length && !scenes.length) steps.push({ id: "scene", do: "add", kind: "scene", text: `Put ${people[0].title} in a moment. One line for each picture is enough.`, action: "Write a scene" });
  const unsplit = scenes.find(c => c.body.trim() && !scenesInChapter.includes(c.id));
  if (unsplit) steps.push({ id: "split-" + unsplit.id, do: "split", cardId: unsplit.id, text: `“${unsplit.title}” is written. See it as pictures.`, action: "Split into pictures" });
  if (people.length > 1 && !people.some(c => linked(c.id))) steps.push({ id: "connect", do: "open", cardId: people[0].id, text: `How do ${people[0].title} and ${people[1].title} know each other?`, action: "Connect them" });
  if (scenes.length && !places.length) steps.push({ id: "world", do: "add", kind: "world", text: "Where does all this happen?", action: "Add a place" });
  if (scenes.length && !of("style").length) steps.push({ id: "style", do: "add", kind: "style", text: "Decide how it should look before you draw much more.", action: "Add art direction" });
  if (scenesInChapter.length) steps.push({ id: "workshop", do: "workshop", text: "Your pictures are waiting in the Workshop.", action: "Go to Workshop" });
  return steps;
}
