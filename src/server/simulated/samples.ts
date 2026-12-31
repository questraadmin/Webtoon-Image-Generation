import { noLook } from "../../domain/looks.ts";
import type { Direction } from "../../domain/direction.ts";
import { KITS } from "./stories.ts";
import { drawRecipe, sceneRecipe, type Fact } from "./picture.ts";

// Original schematic samples, drawn by this app's own code. They show what a
// library entry looks like. They are not artistic direction.
const D = (shot: Direction["shot"], over: Partial<Direction> = {}): Direction => ({ shot, angle: "level", energy: "still", mood: "calm", time: "day", weather: "clear", ...over });
const LIST: [category: string, title: string, tags: string[], purpose: string, brief: string, d: Direction, look: string, w: number, h: number][] = [
  ["style", "Flat colour, heavy line", ["bold", "ink", "graphic"], "Shows how far the outline can carry a picture", "Mara stands in the street", D("medium"), "bold", 800, 900],
  ["character", "One clear silhouette", ["character", "coat", "design"], "Checks that a character reads from their outline", "Mara stands in the bakery", D("wide"), "daylight", 800, 1000],
  ["camera", "Tilted, moving fast", ["tilted", "moving", "runs"], "Makes a chase feel unstable", "Mara runs over the rooftops", D("wide", { angle: "tilted", energy: "moving", time: "sunset" }), "film", 800, 800],
  ["composition", "Small figure, large place", ["alone", "establishing", "quiet"], "Opens a scene or leaves someone alone in it", "Mara waits at the harbour", D("establishing", { time: "morning" }), "storybook", 800, 700],
  ["pose", "Losing balance", ["slips", "falls", "leap", "moving"], "Weight thrown past the feet, cloth trailing", "Mara slips on the rooftops", D("wide", { energy: "moving", mood: "scared", time: "night" }), "neon", 800, 800],
  ["combat", "The moment of impact", ["impact", "slams", "strikes", "fight"], "Contact frame: radial lines and one clear shape", "Mara strikes with a sword", D("medium", { energy: "impact", mood: "angry" }), "bold", 800, 900],
  ["expression", "Fear, eyes wide", ["scared", "close", "afraid"], "Raised brows, small pupils, mouth half open", "Mara, scared", D("close", { mood: "scared", time: "night" }), "moonlit", 800, 800],
  ["expression", "Relief", ["happy", "close", "smiles"], "Closed eyes read as happier than a wide smile", "Mara smiles in the bakery", D("close", { mood: "happy", time: "morning" }), "daylight", 800, 800],
  ["light", "Wet street at night", ["night", "rain", "street", "lanterns"], "Reflections double every light source", "The street in the rain at night", D("establishing", { time: "night", weather: "rain" }), "neon", 800, 800],
  ["material", "Glass that holds light", ["jar", "glass", "glows", "detail"], "One bright edge and one soft inner glow", "The jar glows", D("detail", { time: "night" }), "moonlit", 800, 700],
  ["sequence", "A still beat before the drop", ["pause", "quiet", "eyes", "waits"], "A thin strip that slows the scroll before a reveal", "Her eyes in the street", D("eyes", { time: "sunset" }), "film", 800, 320],
];
export async function addSamples(add: (entry: Record<string, unknown>, picture: Buffer) => Promise<void>) {
  const who = KITS[0].leads[0], facts: Fact[] = [{ id: "sample", kind: "character", title: who.name, body: who.body, values: who.values! }];
  for (const [i, [category, title, tags, purpose, brief, direction, look, w, h]] of LIST.entries()) {
    const recipe = sceneRecipe({ brief, facts, direction, look: { ...noLook, id: look }, w, h, seed: 400 + i * 13 });
    await add({ category, title, tags, purpose, notes: "Sample entry. Replace it with a reference you have chosen.", source: "Drawn by Manga Studio’s own code", credit: "Manga Studio", permission: "own" }, await drawRecipe(recipe));
  }
}
