import { setTimeout as wait } from "node:timers/promises";
import type { LookChoice } from "../../domain/looks.ts";
import { drawRecipe, reviseRecipe, sceneRecipe, type Recipe } from "../simulated/picture.ts";
import { seedOf } from "../simulated/colour.ts";
import { ProviderRefused, type DrawInput, type ImageProvider } from "./types.ts";
import { takeOutcome } from "./rehearsal.ts";

const delay = () => Number(process.env.PLACEHOLDER_DELAY_MS ?? 1200);
/** Original pictures computed on this computer from the story's own choices. No model, no network, no cost. */
export const simulatedArtist: ImageProvider = {
  info: { id: "simulated", name: "Simulated artist", model: "none", paid: false, placeholder: true, simulated: true, methods: ["direct", "rough", "refine", "region"], maxCount: 4 },
  ceiling: () => 0,
  async draw(input, signal) {
    const result = takeOutcome();
    await wait(delay() * (input.sheet ? .5 : 1), undefined, { signal });
    if (result === "fail") throw new ProviderRefused("rehearsed", "This was a rehearsed failure.");
    if (result === "refused") throw new ProviderRefused("content", "This was a rehearsed refusal. The service wouldn’t draw this description. Change the words and try again.");
    if (result === "lost") throw new Error("Rehearsed lost connection.");
    const drawn = [];
    for (let i = 0; i < input.count; i++) {
      const { recipe, base } = await plan(input, i);
      signal.throwIfAborted();
      drawn.push({ image: await drawRecipe(recipe, "all", base), tone: (i + 1) % 5, recipe: JSON.stringify(recipe) });
    }
    return { cost: 0, drawn };
  },
  /** The figure and its background as two pictures, so that the figure can break out of the frame. */
  async separate(recipe) {
    const r = JSON.parse(recipe) as Recipe;
    if (r.kind !== "scene" || r.rough || r.patch || !(r.people.length || r.creatures.length || r.object && r.direction.shot === "detail")) return null;
    return { back: await drawRecipe(r, "back"), front: await drawRecipe(r, "front") };
  },
};
async function plan(input: DrawInput, i: number): Promise<{ recipe: Recipe; base?: { mime: string; bytes: Buffer } }> {
  const facts = input.facts.map(f => ({ id: f.id, kind: f.kind, title: f.title, body: f.body, values: f.values })), look: LookChoice = input.look, seed = seedOf(`${input.nonce}:${i}`);
  if (input.sheet) {
    const f = facts.find(x => x.id === input.sheet!.cardId); if (!f) throw new ProviderRefused("missing", "That card was deleted.");
    if (f.kind === "place") { const slot = input.sheet.slot, time = ["morning", "sunset", "night"].includes(slot) ? slot : f.values.time, base = sceneRecipe({ brief: "", facts: [f], direction: { shot: "establishing", angle: "level", energy: "still", mood: "calm", time: time as "day", weather: (slot === "rain" ? "rain" : f.values.weather) as "clear" }, look, w: input.width, h: input.height, seed: seedOf(f.id) }); return { recipe: { ...base, setting: f.values.setting as Recipe["setting"] } }; }
    const base = sceneRecipe({ brief: f.title, facts: [f], direction: null, look, w: input.width, h: input.height, seed });
    return { recipe: { ...base, kind: "sheet", slot: input.sheet.slot, missing: [], people: f.kind === "character" ? [{ id: f.id, name: f.title, v: f.values, pose: "stand" }] : [], creatures: f.kind === "creature" ? [{ id: f.id, name: f.title, v: f.values }] : [], object: f.kind === "object" ? { name: f.title, form: f.values.form, color: f.values.color, glow: f.values.glow } : null } };
  }
  const old = input.parent?.recipe ? JSON.parse(input.parent.recipe) as Recipe : null;
  // The last of several takes wanders off the sheet on purpose, so that checking and revising can be practised.
  const fresh = () => sceneRecipe({ brief: input.brief, facts, direction: i ? varied(input.direction, i) : input.direction, look, w: input.width, h: input.height, seed, rough: input.method === "rough", earlier: input.earlier, words: input.words, drift: input.method === "direct" && input.count > 1 && i === input.count - 1 });
  if (input.method === "refine" && old) return { recipe: { ...reviseRecipe({ ...old, words: input.words, w: input.width, h: input.height, look: look.id, palette: look.palette }, input.note, seed).recipe, ...(i ? { seed } : {}) } };
  if (input.method === "region" && input.region) {
    if (old) return { recipe: { ...old, patch: { region: input.region, recipe: { ...reviseRecipe(old, input.note || input.brief, seed).recipe, patch: undefined } } } };
    if (input.parent) return { recipe: { ...fresh(), patch: { region: input.region, recipe: fresh() } }, base: { mime: input.parent.mime, bytes: await input.parent.bytes() } };
  }
  return { recipe: fresh() };
}
/** The second take of the same direction tries a neighbouring framing instead of repeating the first. */
const varied = (d: DrawInput["direction"], i: number): DrawInput["direction"] => d && ({ ...d, shot: i % 2 && d.shot === "medium" ? "close" : i % 2 && d.shot === "close" ? "medium" : i % 2 && d.shot === "wide" ? "medium" : d.shot });
