import { randomUUID } from "node:crypto";
import { CAST_KINDS, isCast, parseProfile, sayIt, SLOTS, slotTarget } from "../domain/cast.ts";
import { parseDirection } from "../domain/direction.ts";
import { LOOKS } from "../domain/looks.ts";
import { Invalid, findPanel } from "../domain/strip.ts";
import type { DrawRequest } from "../domain/types.ts";
import { readAsset, saveAsset } from "./assets.ts";
import { one, run, transaction } from "./db.ts";
import { engine } from "./engine/index.ts";
import { found, HttpError, ids, oneOf, text, type Body, type Route } from "./input.ts";
import { createJob } from "./jobs.ts";
import { imageProvider } from "./providers/index.ts";
import { drawRecipe, sceneRecipe } from "./simulated/picture.ts";
import { KITS } from "./simulated/stories.ts";
import { card, cards, now, project, REF, refs, stripOf, TAKE, touch, toTake, type TakeRow } from "./store.ts";
import type { RefRow } from "./api.ts";

// Character sheets, looks, the Visual Director and the layers used for breakouts.

export function drawRequest(value: unknown): DrawRequest {
  const r = (value ?? {}) as Body, n = (v: unknown, low: number, high: number) => {
    if (typeof v !== "number" || !(v >= low && v <= high)) throw new Invalid("Bad drawing settings.");
    return v;
  };
  const method = oneOf(r.method, ["direct", "rough", "refine", "region"]), area = r.region as Body | null;
  const request: DrawRequest = { method, brief: text(r.brief, 20000, "The brief").trim(), count: Math.round(n(r.count, 1, 8)), referenceIds: ids(r.referenceIds, 16),
    cardIds: ids(r.cardIds, 40), parentTakeId: r.parentTakeId == null ? null : text(r.parentTakeId, 64), width: Math.round(n(r.width, 16, 4000)),
    height: Math.round(n(r.height, 16, 20000)), region: area ? { x: n(area.x, 0, 1), y: n(area.y, 0, 1), w: n(area.w, .01, 1), h: n(area.h, .01, 1) } : null,
    direction: parseDirection(r.direction), note: text(r.note ?? "", 2000).trim(), sheet: null };
  if (!request.brief) throw new Invalid("Describe the picture first.");
  if (method === "region" && !request.region) throw new Invalid("Mark the area to change first.");
  if ((method === "region" || method === "refine") && !request.parentTakeId) throw new Invalid("Choose a take to work from first.");
  return request;
}
const castCard = (p: string, id: string) => { const c = card(p, id); if (!isCast(c.kind)) throw new Invalid("Only characters, creatures, places and objects have a sheet."); return { ...c, kind: c.kind }; };

/** The same moment in one look, with the creator’s own lead if there is one. */
export async function lookPicture(p: string, id: string) {
  if (!LOOKS.some(l => l.id === id)) throw new HttpError(404, "That look isn’t available.");
  const all = cards(p), lead = all.find(c => c.kind === "character" && c.profile.values.part === "lead") ?? all.find(c => c.kind === "character"), place = all.find(c => c.kind === "place"), stand = KITS[0].leads[0];
  const who = { id: "lead", kind: "character", title: "Lead", body: "", values: lead && Object.keys(lead.profile.values).length ? lead.profile.values : stand.values! };
  const facts = [who, ...(place ? [{ id: place.id, kind: "place", title: place.title, body: place.body, values: place.profile.values }] : [])];
  const recipe = sceneRecipe({ brief: "Lead", facts, look: { ...project(p).look, id }, w: 640, h: 760, seed: 77, direction: { shot: "medium", angle: "level", energy: "still", mood: "calm", time: (place?.profile.values.time ?? "sunset") as "day", weather: (place?.profile.values.weather ?? "clear") as "clear" } });
  return drawRecipe(recipe);
}

/** A quick sketch of a set of choices, for the builder. It changes nothing and is never stored. */
export async function sketchPicture(p: string, query: URLSearchParams) {
  const kind = oneOf(query.get("kind"), CAST_KINDS), small = query.get("size") === "small", values = parseProfile(kind, { values: JSON.parse(text(query.get("v") ?? "{}", 4000)) }).values, slot = text(query.get("slot") ?? "front", 20), fact = { id: "sketch", kind, title: "Sketch", body: "", values };
  const [w, h] = kind === "place" ? [900, 620] : query.has("tall") ? [560, 860] : slot === "front" && kind === "character" ? [560, 860] : [560, 560], scale = small ? .42 : 1;
  const base = sceneRecipe({ brief: "Sketch", facts: [fact], look: project(p).look, w: Math.round(w * scale), h: Math.round(h * scale), seed: 5, direction: kind === "place" ? { shot: "establishing", angle: "level", energy: "still", mood: "calm", time: values.time as "day" ?? "day", weather: values.weather as "clear" ?? "clear" } : null });
  return drawRecipe(kind === "place" ? base : { ...base, kind: "sheet", slot, missing: [], people: kind === "character" ? [{ id: "sketch", name: "", v: values, pose: "stand" }] : [], creatures: kind === "creature" ? [{ id: "sketch", name: "", v: values }] : [], object: kind === "object" ? { name: "", form: values.form, color: values.color, glow: values.glow } : null });
}

export const artRoutes: Route[] = [
  ["POST", "/projects/:p/cards/:id/draw", ({ p, id, body }) => {
    const c = castCard(p, id), known = [...SLOTS[c.kind].main, ...SLOTS[c.kind].more], slots = ids(body.slots, 12).map(s => found(known.find(k => k.id === s)));
    if (!Object.keys(c.profile.values).length) throw new Invalid("Choose how they look first.");
    if (imageProvider().info.paid) throw new Invalid("Drawing sheets with a paid service isn’t set up yet.");
    // One job for each picture, so a single one can fail, be stopped or be redrawn alone.
    return slots.map(s => createJob({ projectId: p, chapterId: "", panelId: slotTarget(id, s.id), key: randomUUID(), confirmed: false,
      request: { method: "direct", brief: `${c.title}, ${s.name.toLowerCase()}`, count: 1, referenceIds: [], cardIds: [id], region: null, parentTakeId: null, width: c.kind === "place" ? 900 : s.role === "expression" ? 600 : 560, height: c.kind === "place" ? 620 : s.role === "expression" ? 640 : c.kind === "character" ? 1000 : 600, direction: null, note: text(body.note ?? "", 2000), sheet: { cardId: id, slot: s.id } } }));
  }],
  /** Keep these pictures as the approved references. Whatever was there before stays on file. */
  ["POST", "/projects/:p/cards/:id/keep", ({ p, id, body }) => transaction(() => {
    const c = castCard(p, id), known = [...SLOTS[c.kind].main, ...SLOTS[c.kind].more];
    for (const takeId of ids(body.takeIds, 24)) {
      const t = found(one<TakeRow>(`SELECT ${TAKE} FROM takes WHERE id=? AND projectId=?`, takeId, p)), slot = known.find(s => slotTarget(id, s.id) === t.panelId);
      if (!slot || !t.assetId) throw new Invalid("That picture doesn’t belong to this sheet.");
      const old = one<RefRow>("SELECT * FROM refs WHERE cardId=? AND slot=? AND status<>'replaced'", id, slot.id);
      if (old?.assetId === t.assetId) continue;
      if (old) run("UPDATE refs SET status='replaced' WHERE id=?", old.id);
      run(`INSERT INTO refs(${REF},projectId) VALUES(?,?,?,?,?,'approved',?,?,?,'',?)`, randomUUID(), id, t.assetId, slot.role, `${c.title}, ${slot.name.toLowerCase()}`, old?.id ?? null, now(), slot.id, p);
      run("UPDATE takes SET status='new' WHERE panelId=? AND status='accepted'", t.panelId); run("UPDATE takes SET status='accepted' WHERE id=?", takeId);
    }
    touch(p); return refs(p);
  })],
  ["POST", "/projects/:p/cards/:id/say", ({ p, id, body }) => { const c = castCard(p, id); return sayIt(c.kind, parseProfile(c.kind, body.profile ?? c.profile), text(body.text, 500)); }],

  ["POST", "/projects/:p/look/read", async ({ p, body }) => {
    const chosen = ids(body.refIds, 24), list = refs(p).filter(r => chosen.includes(r.id));
    if (!list.length) throw new Invalid("Add a picture to the moodboard first.");
    return engine().style.read({ pictures: await Promise.all(list.map(async r => (await readAsset(r.assetId, p)).bytes)), notes: list.map(r => r.note), story: cards(p).filter(c => c.kind === "style" || c.kind === "premise").map(c => c.body).join(" ") });
  }],
  ["POST", "/projects/:p/advice", async ({ p, body }) => {
    const f = found(findPanel(stripOf(p, text(body.chapterId, 64)), text(body.panelId, 64)) ?? undefined), { memory, director, retriever } = engine();
    return director.advise({ brief: f.panel.brief, panel: f.panel, before: f.sequence.panels[f.index - 1] ?? null, earlier: f.sequence.panels.slice(0, f.index).reverse().map(x => x.brief), facts: memory.recall(p, { text: f.panel.brief, sceneId: f.sequence.sceneId }), look: project(p).look, find: retriever.find });
  }],
  ["POST", "/projects/:p/chapters/:id/notes", ({ p, id }) => engine().director.reviewChapter({ strip: stripOf(p, id) })],
  /** Who and where this picture is about, chosen by the story memory. */
  ["POST", "/projects/:p/recall", ({ p, body }) => engine().memory.recall(p, { text: text(body.text, 4000), sceneId: body.sceneId == null ? null : text(body.sceneId, 64) }).map(({ id }) => id)],

  ["POST", "/projects/:p/takes/:id/layers", async ({ p, id }) => {
    const t = found(one<{ recipe: string | null }>("SELECT recipe FROM takes WHERE id=? AND projectId=?", id, p)), layers = t.recipe ? await imageProvider().separate?.(t.recipe) : null;
    if (!layers) throw new Invalid("This picture is one flat layer, so nothing can step out of its frame. Draw a new take first.");
    const back = await saveAsset(p, layers.back, "Background layer", "simulated"), front = await saveAsset(p, layers.front, "Figure layer", "simulated");
    return { backId: back.id, frontId: front.id };
  }],
  ["PATCH", "/projects/:p/takes/:id", ({ p, id, body }) => {
    const take = toTake(found(one<TakeRow>(`SELECT ${TAKE} FROM takes WHERE id=? AND projectId=?`, id, p))), status = oneOf(body.status, ["new", "accepted", "rejected"]);
    transaction(() => {
      if (status === "accepted") run("UPDATE takes SET status='new' WHERE panelId=? AND status='accepted'", take.panelId);
      run("UPDATE takes SET status=? WHERE id=?", status, id);
    });
    return {};
  }],
];
