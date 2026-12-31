import { guessProfile } from "../../domain/cast.ts";
import { LOOKS } from "../../domain/looks.ts";
import { planBeats, shortTitle } from "../../domain/plan.ts";
import { uid } from "../../domain/strip.ts";
import type { Card, CardKind, Choice, Proposal } from "../../domain/types.ts";
import type { Partner, PartnerInput, PartnerReply } from "../partner.ts";
import { seedOf } from "./colour.ts";
import { kitFor, type Person } from "./stories.ts";

// A simulated Creative Partner. It follows a prepared path with prepared words, so
// the whole journey can be felt today. It does not understand the story, and it
// says so when asked for something it has no answer for.

type Step = "lead" | "foe" | "place" | "look" | "scene" | "layout" | "open";

const first = (name: string) => name.replace(/^(Inspector|Captain|Mr|Mrs|Mother|The)\s+/, "").split(" ")[0];

function where({ cards, story }: PartnerInput): Step {
  const people = cards.filter(c => c.kind === "character"), scene = cards.find(c => c.kind === "scene");
  if (!people.length) return "lead"; if (people.length < 2 && !cards.some(c => c.kind === "creature" && c.profile.values.part === "enemy")) return "foe";
  if (!cards.some(c => c.kind === "place" || c.kind === "world")) return "place";
  if (!story.look.id) return "look"; if (!scene) return "scene"; return story.laidOut ? "open" : "layout";
}
function names(cards: Card[]) {
  const people = cards.filter(c => c.kind === "character"), lead = people.find(c => c.profile.values.part === "lead") ?? people[0], foe = people.find(c => c !== lead);
  const fill = (t: string) => t.replaceAll("{lead}", lead ? first(lead.title) : "the lead").replaceAll("{foe}", foe ? foe.title.startsWith("The ") ? foe.title : first(foe.title) : "a stranger").replaceAll("{place}", cards.find(c => c.kind === "place")?.title ?? "the street").replace(/^\s*[a-z]/gm, c => c.toUpperCase());
  return { lead, foe, fill };
}
/** “A cat burglar who…” gives “cat burglar”. */
const role = (idea: string) => idea.match(/^\s*(?:an?|the|two)\s+([\p{L}' -]{3,36}?)\s+(?:who|that|whose|has|finds?|must|and|is|are|hears?|repairs?|discovers?|learns?|gets?|falls?|can|in|on|with|shares?|steals?)\b/iu)?.[1] ?? "";

function ask(input: PartnerInput, step: Step): { text: string; choices: Choice[] } {
  const premise = input.cards.find(c => c.kind === "premise"), kit = kitFor(`${premise?.title ?? ""} ${premise?.body ?? input.message}`), { lead, fill } = names(input.cards), who = lead ? first(lead.title) : "them";
  const card = (kind: CardKind) => (x: Person): Choice => ({ id: uid(), label: x.name, detail: fill(x.detail), card: { kind, title: x.name, body: fill(x.body), values: x.values } });
  switch (step) {
    case "lead": { const r = role(premise?.body ?? ""); return { text: r ? `Who is the ${r}?` : "Who do we follow?", choices: kit.leads.map(card("character")).map(c => r && c.card ? { ...c, card: { ...c.card, body: `The ${r}. ${c.card.body}` } } : c) }; }
    case "foe": return { text: `Who stands in ${who}’s way?`, choices: kit.foes.map(card("character")) };
    case "place": return { text: "Where does it happen?", choices: kit.places.map(card("place")) };
    case "look": return { text: "How should it look? You can change this whenever you like.", choices: kit.looks.map(id => LOOKS.find(l => l.id === id)!).map(l => ({ id: uid(), label: l.name, detail: l.line, look: l.id })) };
    case "scene": return { text: "How does chapter 1 open?", choices: kit.scenes.map(x => ({ id: uid(), label: x.title, detail: fill(x.detail), card: { kind: "scene" as const, title: x.title, body: fill(x.body) } })) };
    case "layout": { const scene = input.cards.filter(c => c.kind === "scene").at(-1)!; return { text: `“${scene.title}” is ready. Shall I lay it out as pictures? Nothing is drawn yet.`, choices: [{ id: uid(), label: "Lay it out", detail: `${planBeats(scene.body).length} empty pictures, with the words in place`, layout: scene.id }] }; }
    case "open": return { text: "Your pictures are waiting in the chapter.", choices: [{ id: uid(), label: "Open the chapter", detail: "Draw, move and letter it there", go: "workshop" }, { id: uid(), label: "Give me a twist", detail: "Something neither of them knows" }, { id: uid(), label: "Write the next scene", detail: "Carry on from the last line" }] };
  }
}
const heard = (step: Step, name: string) => ({ lead: `${name} is on the board.`, foe: `${name}. That will hurt nicely.`, place: `${name} it is.`, look: `${name}. Good eye.`, scene: `“${name}” is a strong way in.`, layout: "", open: "" })[step];

export const simulatedPartner: Partner = {
  info: { id: "simulated", name: "Practice partner", offline: true, simulated: true },
  async reply(input: PartnerInput): Promise<PartnerReply> {
    const { message, cards, pick } = input, step = where(input), say = (text: string, more: Partial<PartnerReply> = {}): PartnerReply => ({ text, proposals: [], ...more });
    /** Answer, then ask the next thing, at most one question at a time. */
    const next = (text: string, done: Partial<PartnerReply>, after: PartnerInput): PartnerReply => { const s = where(after), q = ask(after, s); return { proposals: [], ...done, text: text ? `${text}\n\n${q.text}` : q.text, choices: q.choices, ask: s }; };
    const pretend = (kind: CardKind, title: string, body: string, values: Record<string, string> = {}) => ({ id: uid(), kind, title, body, status: "idea", profile: { values, locked: [] } }) as unknown as Card;

    if (!cards.some(c => c.kind === "premise") && !pick) {
      const premise = { kind: "premise" as const, title: shortTitle(message, 7) || "The idea", body: message };
      return next(kitFor(message).reply, { add: [premise] }, { ...input, cards: [...cards, pretend("premise", premise.title, premise.body)] });
    }
    if (pick) {
      if (pick.look) return next(heard("look", pick.label), { look: pick.look }, { ...input, story: { ...input.story, look: { ...input.story.look, id: pick.look } } });
      if (pick.card) return next(heard(step, pick.card.title.startsWith("The ") ? pick.card.title : pick.card.kind === "character" ? first(pick.card.title) : pick.card.title), { add: [pick.card] }, { ...input, cards: [...cards, pretend(pick.card.kind, pick.card.title, pick.card.body, pick.card.values)] });
    }
    const scene = cards.find(c => c.kind === "scene" && input.context.some(i => i.id === c.id)) ?? cards.filter(c => c.kind === "scene").at(-1);
    if (pick?.layout || /\b(lay ?out|break .*down|split|storyboard|into pictures|panels?)\b/i.test(message)) {
      const target = cards.find(c => c.id === pick?.layout) ?? scene, beats = target ? planBeats(target.body) : [];
      return target && beats.length ? say(`${beats.length} pictures, one for each beat, with a longer scroll before the big moments.`, { proposals: [{ id: uid(), state: "open", type: "sequence", title: target.title, sceneId: target.id, beats }] })
        : say("There’s no written scene to lay out yet. Tell me what happens first.");
    }
    if (/\btwist|surprise me|what if\b/i.test(message)) {
      const kit = kitFor(cards.find(c => c.kind === "premise")?.body ?? ""), used = cards.filter(c => c.kind === "arc").length, body = names(cards).fill(kit.twists[used % kit.twists.length]);
      return say("Try this one. Keep it only if it makes you want to write.", { proposals: [{ id: uid(), state: "open", type: "card", kind: "arc", title: "A twist", body }] });
    }
    if (/\bnext scene|another scene|scene (two|2|3|three)\b/i.test(message)) {
      const kit = kitFor(cards.find(c => c.kind === "premise")?.body ?? ""), left = kit.scenes.filter(x => !cards.some(c => c.title === x.title)), { fill } = names(cards);
      return left.length ? say("Here’s where I’d go next.", { choices: left.map(x => ({ id: uid(), label: x.title, detail: fill(x.detail), card: { kind: "scene" as const, title: x.title, body: fill(x.body) } })), ask: "scene" }) : say("I’ve run out of prepared scenes. Write the next one here, line by line, with speech in quotes, and I’ll lay it out.");
    }
    // “You pick” and an answer in the creator's own words both move the story on.
    if (/^\s*you (pick|choose|decide)\b/i.test(message) && step !== "open") {
      const { choices } = ask(input, step), one = choices[seedOf(input.cards.map(c => c.id).join()) % choices.length];
      return simulatedPartner.reply({ ...input, message: one.label, pick: one });
    }
    const question = /\?\s*$/.test(message);
    if (!question && input.asked && input.asked === step && ["lead", "foe", "place", "scene"].includes(step)) {
      const kind: CardKind = step === "place" ? "place" : step === "scene" ? "scene" : "character", called = message.match(/\b(?:called|named)\s+([\p{Lu}][\p{L}'’-]*(?:\s+[\p{Lu}][\p{L}'’-]*){0,2})/u)?.[1] ?? message.match(/^\s*([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){0,2})(?=\s*[,.:-]|\s+(?:is|who|the)\b|$)/u)?.[1];
      const title = called ?? (shortTitle(message, 5) || "Untitled"), values = kind === "scene" ? undefined : { ...guessProfile(kind, title, message), ...(kind === "character" ? { part: step === "lead" ? "lead" : guessProfile(kind, title, message).part === "friend" ? "enemy" : guessProfile(kind, title, message).part } : {}) };
      const added = { kind, title, body: message, values };
      return next(heard(step, title), { add: [added] }, { ...input, cards: [...cards, pretend(kind, title, message, values)] });
    }
    const kinds: [CardKind, RegExp][] = [["scene", /\b(scene|opens? (with|on))\b/i], ["creature", /\b(creature|pet|monster|cat|dog|fox|dragon|bird)\b/i], ["object", /\b(sword|jar|key|book|lantern|radio|letter|clock|object)\b/i], ["character", /\b(character|friend|rival|enemy|villain|mentor|sister|brother|mother|father|named|called)\b/i], ["place", /\b(place|street|city|forest|room|shop|school|harbour|temple|shrine)\b/i], ["world", /\b(rule|magic|law|history|legend)\b/i]];
    const kind = !question && kinds.find(([, t]) => t.test(message))?.[0];
    if (kind) { const title = message.match(/\b(?:called|named)\s+([\p{Lu}][\p{L}'’-]*(?:\s+[\p{Lu}][\p{L}'’-]*){0,2})/u)?.[1] ?? shortTitle(message.replace(/^(please\s+)?(add|create|make|give me)\s+(an?|the)?\s*/i, ""), 5);
      const p: Proposal = { id: uid(), state: "open", type: "card", kind, title: title.replace(/^./, c => c.toUpperCase()), body: message }; return say("I wrote that up in your words. Keep it if it’s right.", { proposals: [p] }); }
    const q = ask(input, step);
    return say(`I’m a practice partner with prepared answers, so I can’t follow that one. A real one will.\n\n${q.text}`, { choices: q.choices, ask: step });
  },
};

