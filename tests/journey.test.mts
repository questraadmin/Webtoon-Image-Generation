import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import type { Card, Choice, Message, Project, Reference, Release, Snapshot, Take, Job } from "../src/domain/types.ts";
import type { Panel, Strip } from "../src/domain/strip.ts";

const dir = mkdtempSync(join(tmpdir(), "manga-journey-"));
process.env.MANGA_STUDIO_DATA = dir; process.env.PLACEHOLDER_DELAY_MS = "1";
delete process.env.MANGA_STUDIO_PICTURES; delete process.env.MANGA_STUDIO_PARTNER;
// Nothing in the simulated studio may reach the network.
globalThis.fetch = () => { throw new Error("The simulated studio tried to use the network."); };
const { handle } = await import("../src/server/api.ts");
const { beatsToSequence } = await import("../src/domain/plan.ts");
const { all } = await import("../src/server/db.ts");
after(() => rmSync(dir, { recursive: true, force: true }));

const ask = (method: string, path: string, body?: unknown) => handle(new Request("http://127.0.0.1:3000/api" + path, { method, headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }));
async function call<T>(method: string, path: string, body?: unknown): Promise<T> { const r = await ask(method, path, body), data = await r.json(); assert.ok(r.ok, `${method} ${path}: ${JSON.stringify(data)}`); return data as T; }
async function refused(method: string, path: string, body?: unknown) { const r = await ask(method, path, body); assert.ok(!r.ok, `${method} ${path} should be refused`); return (await r.json() as { error: string }).error; }
type Drawing = { jobs: Job[]; takes: Take[] };
async function settled(p: string) { for (let i = 0; i < 400; i++) { const d = await call<Drawing>("GET", p + "/drawing"); if (!d.jobs.some(j => j.status === "queued" || j.status === "running")) return d; await new Promise(r => setTimeout(r, 25)); } throw new Error("Drawing never finished"); }
const snap = (p: string) => call<Snapshot>("GET", p), last = (s: Snapshot): Message => s.messages.at(-1)!;
const pick = async (p: string, c: Choice) => { await call("POST", p + "/messages", { text: c.label, context: [], pick: c.id }); return snap(p); };
const draw = (over: object) => ({ method: "direct", brief: "x", count: 1, referenceIds: [], cardIds: [], parentTakeId: null, width: 800, height: 700, region: null, ...over });

test("one sentence becomes a drawn, revised, published chapter, and all of it is still there afterwards", async () => {
  const { id } = await call<{ id: string }>("POST", "/projects", { idea: "A thief who only steals bad memories" }), p = `/projects/${id}`;
  let s = await snap(p);
  assert.equal(s.partner.simulated, true); assert.equal(s.provider.simulated, true); assert.ok(s.engine.length >= 6);
  assert.deepEqual(s.cards.map(c => c.kind), ["premise"]); assert.equal(last(s).meta!.choices!.length, 3); assert.match(last(s).text, /thief/);

  // Three ways to answer: pick, say it yourself, and “You pick”.
  s = await pick(p, last(s).meta!.choices![0]); const lead = s.cards.find(c => c.kind === "character")!;
  assert.equal(lead.status, "idea", "a choice is never canon by itself"); assert.equal(lead.profile.values.part, "lead");
  assert.equal(s.messages.flatMap(m => m.meta?.choices ?? []).length, 6); assert.ok(s.messages.some(m => m.meta?.picked));
  await call("POST", p + "/messages", { text: "Inspector Vale, a patient detective with a scar", context: [] }); s = await snap(p);
  const foe = s.cards.find(c => c.title === "Inspector Vale")!; assert.equal(foe.profile.values.mark, "scar"); assert.equal(foe.profile.values.outfit, "suit");
  await call("POST", p + "/messages", { text: "You pick", context: [] }); s = await snap(p); assert.ok(s.cards.some(c => c.kind === "place"));
  s = await pick(p, last(s).meta!.choices![0]); assert.ok(s.project.look.id, "the look is chosen in conversation too");
  s = await pick(p, last(s).meta!.choices![0]); const scene = s.cards.find(c => c.kind === "scene")!;
  assert.ok(s.links.some(l => l.fromId === scene.id && l.toId === lead.id), "the scene is connected to whoever is in it");
  s = await pick(p, last(s).meta!.choices!.find(c => c.layout)!); const plan = last(s).proposals[0]; assert.equal(plan.type, "sequence"); assert.equal(plan.state, "open", "laying out waits for a yes");
  await call("POST", p + "/messages", { text: "What is the capital of France?", context: [] }); assert.match(last(await snap(p)).text, /prepared answers/, "it says so when it can’t follow");

  // Character builder.
  const said = await call<{ values: Record<string, string>; kept: string[] }>("POST", `${p}/cards/${lead.id}/say`, { text: "make her hair silver hair and add a hat", profile: { values: lead.profile.values, locked: ["hairColor"] } });
  assert.ok(said.values.extras.includes("hat")); assert.equal(said.values.hairColor, lead.profile.values.hairColor); assert.deepEqual(said.kept, ["Colour"]);
  const changed = await call<Card>("PATCH", `${p}/cards/${lead.id}`, { profile: { values: said.values, locked: ["hairColor"] } }); assert.deepEqual(changed.profile.locked, ["hairColor"]);
  await call("POST", `${p}/cards/${lead.id}/draw`, { slots: ["front", "side", "back", "happy"] }); let d = await settled(p);
  assert.equal(d.takes.length, 4); assert.ok(d.takes.every(t => t.source === "simulated" && t.assetId && t.review));
  let refs = await call<Reference[]>("POST", `${p}/cards/${lead.id}/keep`, { takeIds: d.takes.map(t => t.id) });
  assert.deepEqual(refs.filter(r => r.cardId === lead.id && r.status === "approved").map(r => r.slot).sort(), ["back", "front", "happy", "side"]);
  await call("POST", `${p}/cards/${lead.id}/draw`, { slots: ["front"] }); d = await settled(p); refs = await call("POST", `${p}/cards/${lead.id}/keep`, { takeIds: [d.takes.find(t => t.panelId.endsWith(":front") && t.status === "new")!.id] });
  assert.equal(refs.filter(r => r.slot === "front" && r.status === "approved").length, 1); assert.equal(refs.filter(r => r.slot === "front" && r.status === "replaced").length, 1, "the earlier picture is kept on file");

  // Lay the scene out and draw it.
  assert.ok(plan.type === "sequence"); const seq = beatsToSequence(plan.beats, plan.title, plan.sceneId), chapterId = s.chapters[0].id, doc: Strip = { v: 1, sequences: [seq] };
  let rev = (await call<{ rev: number }>("PUT", `${p}/chapters/${chapterId}`, { rev: s.chapters[0].rev, doc })).rev;
  const job = (panel: Panel, over = {}) => call<Job>("POST", p + "/jobs", { chapterId, panelId: panel.id, key: crypto.randomUUID(), confirmed: false, request: draw({ brief: panel.brief, width: panel.w, height: panel.h, cardIds: [lead.id, foe.id], ...over }) });
  const one = seq.panels[1], advice = await call<{ direction: object; why: string }>("POST", p + "/advice", { chapterId, panelId: one.id }); assert.ok(advice.why.length > 10);
  await job(one, { count: 3, direction: advice.direction }); d = await settled(p); let takes = d.takes.filter(t => t.panelId === one.id); assert.equal(takes.length, 3);
  const bad = takes.filter(t => t.review!.checks.some(c => !c.ok)); assert.equal(bad.length, 1, "one take in a set drifts, so that checking can be practised"); assert.match(bad[0].review!.summary, /drifted/);
  await call("PATCH", `${p}/takes/${bad[0].id}`, { status: "rejected" });
  await job(one, { method: "refine", parentTakeId: bad[0].id, note: "Match the character sheet, move closer" }); d = await settled(p); takes = d.takes.filter(t => t.panelId === one.id);
  const fixed = takes.find(t => t.note.startsWith("Match"))!; assert.ok(fixed.review!.checks.find(c => c.id === "match")!.ok);
  await call("PATCH", `${p}/takes/${fixed.id}`, { status: "accepted" });
  const layers = await call<{ backId: string; frontId: string }>("POST", `${p}/takes/${fixed.id}/layers`, {}); one.breakout = layers; one.assetId = fixed.assetId; one.takeId = fixed.id;

  // Trouble, practised.
  for (const [outcome, status, words] of [["fail", "failed", /rehearsed failure/], ["refused", "failed", /wouldn’t draw/], ["lost", "failed", /./]] as const) { await call("POST", "/usage/rehearse", { outcome }); const j = await job(seq.panels[0]); const done = (await settled(p)).jobs.find(x => x.id === j.id)!; if (outcome !== "lost") assert.equal(done.status, status); else assert.ok(["failed", "unknown"].includes(done.status)); assert.match(done.error ?? "", words); }

  rev = (await call<{ rev: number }>("PUT", `${p}/chapters/${chapterId}`, { rev, doc })).rev;
  assert.match(await refused("POST", `${p}/chapters/${chapterId}/publish`, { title: "One" }), /aren’t drawn/);
  for (const panel of seq.panels) if (!panel.assetId) await job(panel); d = await settled(p);
  for (const panel of seq.panels) if (!panel.assetId) { const t = d.takes.find(x => x.panelId === panel.id)!; panel.assetId = t.assetId; panel.takeId = t.id; }
  seq.letters[0].text = "Rewritten by hand."; rev = (await call<{ rev: number }>("PUT", `${p}/chapters/${chapterId}`, { rev, doc })).rev;
  assert.ok(Array.isArray(await call("POST", `${p}/chapters/${chapterId}/notes`, {})));

  // Private until it is published, then a frozen copy.
  assert.equal((await call<{ chapters: unknown[] }>("GET", `/shelf/${id}`)).chapters.length, 0);
  await call("PATCH", p, { series: { logline: "She steals bad memories.", genre: "Mystery", audience: "Teen" } });
  const released = await call<Release[]>("POST", `${p}/chapters/${chapterId}/publish`, { title: "The slip", note: "Hello" }); assert.equal(released[0].endedAt, null);
  seq.letters[0].text = "Changed afterwards."; await call("PUT", `${p}/chapters/${chapterId}`, { rev, doc });
  const read = await call<{ doc: Strip }>("GET", `/shelf/${id}/${chapterId}`); assert.equal(read.doc.sequences[0].letters[0].text, "Rewritten by hand."); assert.ok(read.doc.sequences[0].panels.every(x => x.brief === ""), "the creator’s notes stay private");

  // A copy is complete and separate.
  const copy = await call<{ id: string }>("POST", p + "/duplicate"), c = await snap(`/projects/${copy.id}`); assert.equal(c.cards.length, s.cards.length); assert.equal(c.project.series.genre, "Mystery"); assert.equal(c.project.look.id, s.project.look.id);
  assert.ok((await call<Drawing>("GET", `/projects/${copy.id}/drawing`)).takes.some(t => t.panelId === `card:${c.cards.find(x => x.title === lead.title)!.id}:front`));

  await call("POST", `${p}/chapters/${chapterId}/unpublish`); assert.equal((await call<{ chapters: unknown[] }>("GET", `/shelf/${id}`)).chapters.length, 0);
  assert.equal(all("SELECT * FROM ai_calls").length, 0, "no AI service was called"); assert.ok(all<{ costState: string }>("SELECT costState FROM jobs").every(j => !["reserved", "unconfirmed"].includes(j.costState)));
});

test("the look can come from a moodboard, and the library only offers cleared references", async () => {
  type Entry = { id: string; title: string; permission: string; sample: boolean; hasPicture: boolean; category: string };
  const { id } = await call<{ id: string }>("POST", "/projects", { title: "Board" }), p = `/projects/${id}`, samples = await call<Entry[]>("GET", "/library");
  assert.ok(samples.length >= 10 && samples.every(e => e.sample && e.hasPicture)); assert.equal(new Set(samples.map(e => e.category)).size, 10);
  const mine = await call<Entry>("POST", "/library", { category: "light", title: "Rain on glass", tags: ["Rain", "night"], source: "Photograph", permission: "unknown" });
  assert.match(await refused("POST", `${p}/library/${mine.id}/use`), /isn’t cleared/);
  const { rank } = await import("../src/domain/library.ts"), list = await call<never[]>("GET", "/library"); assert.ok(!rank(list, "rain at night", ["light"], 20).some(r => r.entry.title === "Rain on glass"));
  await call("PATCH", `/library/${mine.id}`, { permission: "own" }); assert.ok(rank(await call<never[]>("GET", "/library"), "rain at night", ["light"], 20).some(r => r.entry.title === "Rain on glass"));
  await refused("POST", "/library", { category: "nonsense", title: "x" });
  const refs = await call<Reference[]>("POST", `${p}/library/${samples.find(e => e.category === "light")!.id}/use`); assert.equal(refs.length, 1);
  await call("PATCH", `${p}/refs/${refs[0].id}`, { note: "The wet light" });
  const reading = await call<{ lookId: string; palette: string[] }>("POST", p + "/look/read", { refIds: [refs[0].id] }); assert.ok(reading.palette.length >= 2);
  const { look } = await call<Project>("PATCH", p, { look: { id: reading.lookId, palette: reading.palette } }); assert.deepEqual(look.palette, reading.palette);
  await refused("PATCH", p, { look: { id: "made-up" } });
  const seen = await ask("GET", `${p}/looks/neon`); assert.equal(seen.headers.get("content-type"), "image/webp"); assert.ok((await seen.arrayBuffer()).byteLength > 3000);
  assert.ok((await call<{ removed: number }>("DELETE", "/library")).removed >= 10); assert.equal((await call<Entry[]>("GET", "/library")).length, 1, "removed samples stay removed");
});
