import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { deflateSync, crc32 } from "node:zlib";

const root = mkdtempSync(join(tmpdir(), "manga-studio-"));
process.env.MANGA_STUDIO_DATA = root;
process.env.PLACEHOLDER_DELAY_MS = "5";
const { handle } = await import("../src/server/api.ts");
const { run, one, openDatabase } = await import("../src/server/db.ts");
const { queueIdle } = await import("../src/server/jobs.ts");
const { spending } = await import("../src/server/spend.ts");
const { setProvider } = await import("../src/server/providers/index.ts");
const { ProviderRefused } = await import("../src/server/providers/types.ts");
const { newLetter, newPanel, newSequence } = await import("../src/domain/strip.ts");

const origin = "http://127.0.0.1:3000";
/* eslint-disable @typescript-eslint/no-explicit-any */
async function api(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: any }> {
  const raw = body instanceof Uint8Array;
  const r = await handle(new Request(origin + "/api" + path, { method, headers: { host: "127.0.0.1:3000", ...(method === "GET" ? {} : { origin }), ...headers },
    body: body === undefined ? undefined : raw ? body as BodyInit : JSON.stringify(body) }));
  return { status: r.status, data: r.headers.get("content-type")?.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
}
export function png(w = 4, h = 4) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.alloc((w + 1) * h, 120))), chunk("IEND", Buffer.alloc(0))]);
}
async function setup(idea = "") {
  const { data: { id } } = await api("POST", "/projects", { idea, title: "Test story" });
  const snap = (await api("GET", `/projects/${id}`)).data, chapterId = snap.chapters[0].id;
  const doc = { v: 1, sequences: [newSequence({ panels: [newPanel(), newPanel()] })] };
  assert.equal((await api("PUT", `/projects/${id}/chapters/${chapterId}`, { rev: 1, doc })).status, 200);
  const draw = (over = {}, panel = 0, key = crypto.randomUUID()) => api("POST", `/projects/${id}/jobs`, { chapterId, panelId: doc.sequences[0].panels[panel].id, key, confirmed: true,
    request: { method: "direct", brief: "A quiet street", count: 2, referenceIds: [], cardIds: [], region: null, parentTakeId: null, width: 800, height: 900, ...over } });
  const drawing = async () => (await api("GET", `/projects/${id}/drawing`)).data;
  return { p: `/projects/${id}`, id, chapterId, doc, draw, drawing };
}

test("requests from other sites and hosts are refused", async () => {
  assert.equal((await api("GET", "/home", undefined, { host: "evil.example" })).status, 403);
  assert.equal((await api("POST", "/projects", {}, { origin: "https://evil.example" })).status, 403);
  assert.equal((await api("GET", "/home", undefined, { "sec-fetch-site": "cross-site" })).status, 403);
});

test("an idea becomes a project with a suggestion, not a silent fact", async () => {
  const { data } = await api("POST", "/projects", { idea: "A lighthouse keeper hears the sea speak." });
  const snap = (await api("GET", `/projects/${data.id}`)).data;
  assert.equal(snap.project.title, "A lighthouse keeper hears the sea");
  assert.equal(snap.cards.length, 0);
  assert.equal(snap.messages[1].proposals[0].kind, "premise");
});

test("canon edits keep history and flag linked scenes without changing them", async () => {
  const { p } = await setup();
  const hero = (await api("POST", `${p}/cards`, { kind: "character", title: "Ren", body: "Left-handed." })).data;
  const scene = (await api("POST", `${p}/cards`, { kind: "scene", title: "Duel", body: "Ren draws with his left hand." })).data;
  await api("POST", `${p}/links`, { fromId: scene.id, toId: hero.id, label: "appears" });
  await api("PATCH", `${p}/cards/${hero.id}`, { body: "Left-handed swordsman." });
  assert.equal((await api("GET", p)).data.cards.find((c: any) => c.id === scene.id).needsReview, false);
  await api("PATCH", `${p}/cards/${hero.id}`, { status: "canon" });
  await api("PATCH", `${p}/cards/${hero.id}`, { body: "Right-handed.", rev: 3 });
  const after = (await api("GET", p)).data.cards.find((c: any) => c.id === scene.id);
  assert.equal(after.needsReview, true);
  assert.equal(after.body, scene.body);
  assert.equal((await api("GET", `${p}/cards/${hero.id}/versions`)).data.length, 4);
  assert.equal((await api("PATCH", `${p}/cards/${hero.id}`, { body: "Stale", rev: 1 })).status, 409);
  assert.equal((await api("POST", `${p}/cards/${hero.id}/undelete`)).status, 200);
});

test("uploads are checked by content, stored privately and scoped to one project", async () => {
  const { p } = await setup(), other = await setup();
  assert.equal((await api("POST", `${p}/assets`, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).status, 400);
  assert.equal((await api("POST", `${p}/assets`, png(20000, 1))).status, 400);
  assert.equal((await api("POST", `${p}/assets`, Buffer.alloc(21 * 1024 * 1024))).status, 413);
  const { data: asset } = await api("POST", `${p}/assets`, png(6, 9), { "x-file-name": encodeURIComponent("../../rén.png") });
  assert.deepEqual([asset.width, asset.height, asset.mayShare, asset.name], [6, 9, false, "../../rén.png"]);
  assert.ok(readdirSync(join(root, "assets")).includes(asset.id));
  assert.deepEqual((await api("GET", `/assets/${asset.id}`)).data, png(6, 9));
  assert.equal((await api("GET", "/assets/..%2Fstudio.db")).status, 404);
  assert.equal((await api("POST", `${other.p}/refs`, { assetId: asset.id, role: "sheet" })).status, 404);
  other.doc.sequences[0].panels[0].assetId = asset.id;
  assert.equal((await api("PUT", `${other.p}/chapters/${other.chapterId}`, { rev: 2, doc: other.doc })).status, 400);
});

test("replacing a reference keeps the old one and it can come back", async () => {
  const { p } = await setup();
  const a = (await api("POST", `${p}/assets`, png())).data, b = (await api("POST", `${p}/assets`, png(5, 5))).data;
  const [first] = (await api("POST", `${p}/refs`, { assetId: a.id, role: "sheet", label: "Front" })).data;
  const [old, next] = (await api("POST", `${p}/refs`, { assetId: b.id, replacesId: first.id })).data;
  assert.deepEqual([old.status, next.status, next.role], ["replaced", "idea", "sheet"]);
  const back = (await api("PATCH", `${p}/refs/${first.id}`, { restore: true })).data;
  assert.deepEqual(back.map((r: any) => r.status), ["idea", "replaced"]);
});

test("stale chapter saves are refused and versions restore", async () => {
  const { p, chapterId, doc } = await setup(), at = `${p}/chapters/${chapterId}`;
  await api("POST", `${at}/versions`, { label: "Two pictures" });
  assert.equal((await api("PUT", at, { rev: 1, doc })).status, 409);
  assert.equal((await api("PUT", at, { rev: 2, doc: { v: 1, sequences: [] } })).status, 200);
  const versions = (await api("GET", `${at}/versions`)).data, saved = versions.find((v: any) => v.label === "Two pictures");
  const restored = (await api("POST", `${at}/versions/${saved.id}`)).data;
  assert.deepEqual(restored.doc, doc);
  assert.ok((await api("GET", `${at}/versions`)).data.some((v: any) => v.label === "Before restoring"));
});

test("drawing adds takes and never touches the picture in use", async () => {
  const { p, chapterId, doc, draw, drawing } = await setup();
  const key = crypto.randomUUID(), first = await draw({}, 0, key), again = await draw({}, 0, key);
  assert.equal(first.data.id, again.data.id);
  assert.equal((await draw()).data.code, "busy");
  await queueIdle();
  const { jobs, takes } = await drawing();
  assert.equal(jobs[0].status, "succeeded");
  assert.deepEqual(takes.map((t: any) => [t.source, t.status, t.assetId]), [["placeholder", "new", null], ["placeholder", "new", null]]);
  assert.deepEqual((await api("GET", `${p}/chapters/${chapterId}`)).data.doc, doc);
  assert.equal(spending().trial, 0);
  assert.equal((await draw({ method: "region" })).status, 400);
});

test("failures and stopped requests are recorded, and trying again works", async () => {
  const { p, draw, drawing } = await setup();
  await api("POST", "/usage/rehearse", { outcome: "fail" });
  await draw(); await queueIdle();
  assert.equal((await drawing()).jobs[0].status, "failed");
  await draw(); const waiting = await draw({}, 1);
  await api("POST", `${p}/jobs/${waiting.data.id}/cancel`); await queueIdle();
  assert.deepEqual((await drawing()).jobs.map((j: any) => j.status).sort(), ["cancelled", "failed", "succeeded"]);
});

test("a duplicate preserves writing and history, relinks art, and starts private", async () => {
  const { p, chapterId, doc } = await setup();
  const asset = (await api("POST", `${p}/assets`, png())).data;
  await api("PATCH", `${p}/assets/${asset.id}`, { mayShare: true });
  await api("PATCH", p, { partnerId: "luna", allow: true });
  const hero = (await api("POST", `${p}/cards`, { kind: "character", title: "Ren" })).data;
  const writing = `The note reads ${hero.id}.`;
  const scene = (await api("POST", `${p}/cards`, { kind: "scene", title: writing, body: writing })).data;
  await api("PATCH", `${p}/cards/${scene.id}`, { rev: 1, body: writing + " In red ink." });
  await api("POST", `${p}/links`, { fromId: scene.id, toId: hero.id, label: writing });
  await api("POST", `${p}/refs`, { assetId: asset.id, cardId: hero.id, role: "sheet", label: writing });

  const seq = doc.sequences[0], panel = seq.panels[0];
  panel.id = "legacy-panel";
  const take = (await api("POST", `${p}/takes`, { panelId: panel.id, assetId: asset.id })).data;
  Object.assign(panel, { assetId: asset.id, takeId: take.id, brief: writing, alt: writing });
  Object.assign(seq, { sceneId: scene.id, title: writing, letters: [newLetter({ panelId: panel.id, text: writing })] });
  assert.equal((await api("PUT", `${p}/chapters/${chapterId}`, { rev: 2, doc })).status, 200);
  await api("POST", `${p}/chapters/${chapterId}/versions`, { label: writing });
  const reply = await api("POST", `${p}/messages`, { text: writing, offline: true, context: [{ type: "panel", id: panel.id, label: writing, detail: writing }] });
  run("UPDATE messages SET proposals=? WHERE id=?", JSON.stringify([
    { id: crypto.randomUUID(), state: "open", type: "revise", cardId: scene.id, title: writing, body: writing },
  ]), reply.data[0].id);

  const { data: { id } } = await api("POST", `${p}/duplicate`);
  const path = `/projects/${id}`, copy = (await api("GET", path)).data;
  assert.equal(copy.project.partnerId, "offline");
  assert.deepEqual(copy.project.allowed, []);
  assert.equal(copy.assets[0].mayShare, false);
  assert.equal((await api("GET", p)).data.assets[0].mayShare, true);
  const [copiedHero, copiedScene] = copy.cards;
  assert.equal(copy.references[0].cardId, copiedHero.id);
  assert.equal(copy.references[0].label, writing);
  assert.notEqual(copiedHero.id, hero.id);
  assert.deepEqual([copy.links[0].fromId, copy.links[0].toId, copy.links[0].label], [copiedScene.id, copiedHero.id, writing]);
  const chapters = `${path}/chapters/${copy.project.chapterId}`;
  const strip = (await api("GET", chapters)).data.doc;
  const copiedSequence = strip.sequences[0], copiedPanel = copiedSequence.panels[0];
  const copiedTake = (await api("GET", `${path}/drawing`)).data.takes[0];
  assert.notEqual(copiedPanel.id, panel.id);
  assert.deepEqual([copiedPanel.assetId, copiedPanel.takeId, copiedTake.panelId], [copy.assets[0].id, copiedTake.id, copiedPanel.id]);
  assert.deepEqual([copiedSequence.sceneId, copiedSequence.title, copiedPanel.brief, copiedPanel.alt], [copiedScene.id, writing, writing, writing]);
  assert.deepEqual([copiedSequence.letters[0].panelId, copiedSequence.letters[0].text], [copiedPanel.id, writing]);
  const [mine, partner] = copy.messages;
  assert.equal(mine.text, writing);
  assert.deepEqual(mine.context[0], { type: "panel", id: copiedPanel.id, label: writing, detail: writing });
  assert.deepEqual([partner.proposals[0].cardId, partner.proposals[0].body], [copiedScene.id, writing]);
  const cardHistory = (await api("GET", `${path}/cards/${copiedScene.id}/versions`)).data;
  assert.deepEqual(cardHistory.map((v: { body: string }) => v.body), [writing + " In red ink.", writing]);
  const chapterHistory = (await api("GET", chapters + "/versions")).data;
  assert.equal(chapterHistory[0].label, writing);
  const restored = await api("POST", chapters + "/versions/" + chapterHistory[0].id);
  assert.deepEqual(restored.data.doc, strip);

  await api("PATCH", p, { status: "trashed" });
  assert.equal((await api("DELETE", p, { confirm: "wrong" })).status, 400);
  assert.equal((await api("DELETE", p, { confirm: "Test story" })).status, 200);
  assert.deepEqual((await api("GET", `/assets/${copy.assets[0].id}`)).data, png());
});

test("a failed duplicate cleans up any copied asset files", async () => {
  const { p } = await setup();
  await api("POST", `${p}/assets`, png());
  const missing = (await api("POST", `${p}/assets`, png())).data;
  const assets = join(root, "assets");
  unlinkSync(join(assets, missing.id));
  const files = readdirSync(assets).sort(), projects = (await api("GET", "/home")).data.projects.length;
  assert.equal((await api("POST", `${p}/duplicate`)).status, 500);
  assert.deepEqual(readdirSync(assets).sort(), files);
  assert.equal((await api("GET", "/home")).data.projects.length, projects);
});

test("a paid service cannot spend past the limits", async t => {
  t.after(() => { setProvider(null); for (const k of ["ENABLE_LIVE_AI", "MAX_REQUEST_USD", "MAX_DAILY_USD", "MAX_MONTHLY_USD", "MAX_TRIAL_USD"]) delete process.env[k]; });
  let calls = 0, ceiling: number | null = 200_000, answer = async () => ({ cost: 50_000 as number | null, drawn: [{ image: png(8, 8) as Buffer | null, tone: 0 }] });
  setProvider({ info: { id: "fake", name: "Fake paid", model: "f1", paid: true, placeholder: false, methods: ["direct", "refine"], maxCount: 2 },
    ceiling: () => ceiling, draw: async () => { calls++; await new Promise(r => setTimeout(r, 40)); return answer(); } });
  const { p, id, chapterId, doc, draw, drawing } = await setup();
  assert.equal((await draw()).data.code, "live-off");
  process.env.ENABLE_LIVE_AI = "true";
  assert.equal((await draw()).data.code, "request-cap");
  Object.assign(process.env, { MAX_REQUEST_USD: "0.25", MAX_DAILY_USD: "0.45", MAX_MONTHLY_USD: "1", MAX_TRIAL_USD: "1" });
  assert.equal((await api("POST", `${p}/jobs`, { chapterId, panelId: doc.sequences[0].panels[0].id, key: "unconfirmed", request: { method: "direct", brief: "x", count: 1, referenceIds: [], cardIds: [], region: null, parentTakeId: null, width: 800, height: 900 } })).data.code, "confirm");
  ceiling = null; assert.equal((await draw()).data.code, "no-price"); ceiling = 200_000;
  const secret = (await api("POST", `${p}/assets`, png())).data;
  assert.equal((await draw({ referenceIds: [secret.id] })).data.code, "private");
  assert.equal(calls, 0);

  // Both reservations count at once, so the second is weighed against the first.
  assert.equal((await draw({}, 0)).status, 200); assert.equal((await draw({}, 1)).status, 200);
  assert.equal(spending().daily, 400_000);
  assert.equal((await draw({}, 0)).status, 409);
  await queueIdle();
  assert.deepEqual([spending().settled, spending().held, calls], [100_000, 0, 2]);
  assert.equal((await drawing()).takes[0].source, "generated");

  answer = async () => { throw new Error("socket closed"); };
  await draw(); await queueIdle();
  const lost = (await drawing()).jobs[0];
  assert.deepEqual([lost.status, lost.costState, spending().held], ["unknown", "unconfirmed", 200_000]);
  assert.equal((await draw()).data.code, "daily-cap");
  await api("POST", `/usage/settle/${lost.id}`, { usd: 0 });
  assert.equal(spending().held, 0);

  answer = async () => { throw new ProviderRefused("rate-limit", "Too many requests"); };
  await draw(); await queueIdle();
  assert.deepEqual([(await drawing()).jobs[0].costState, spending().held, calls], ["released", 0, 4]);

  answer = async () => ({ cost: 300_000, drawn: [{ image: null, tone: 1 }] });
  await draw(); await queueIdle();
  process.env.MAX_DAILY_USD = "1";
  assert.equal((await draw()).data.code, "over-estimate");
  // Spending history outlives the project.
  await api("PATCH", p, { status: "trashed" }); await api("DELETE", p, { confirm: "Test story" });
  assert.equal(one<{ n: number }>("SELECT COUNT(*) n FROM jobs WHERE projectId=?", id)!.n, 5);
  run("DELETE FROM jobs WHERE projectId=?", id);
});

test("a generated picture is reworked only after the creator allows sending it", async t => {
  t.after(() => { setProvider(null); for (const k of ["ENABLE_LIVE_AI", "MAX_REQUEST_USD", "MAX_DAILY_USD", "MAX_MONTHLY_USD", "MAX_TRIAL_USD"]) delete process.env[k]; });
  const sent: boolean[] = [];
  setProvider({ info: { id: "fake", name: "Fake paid", model: "f1", paid: true, placeholder: false, methods: ["direct", "refine"], maxCount: 2 },
    ceiling: () => 1000, draw: async input => { sent.push(!!input.parent && (await input.parent.bytes()).length > 0); return { cost: 500, drawn: [{ image: png(8, 8), tone: 0 }] }; } });
  Object.assign(process.env, { ENABLE_LIVE_AI: "true", MAX_REQUEST_USD: "1", MAX_DAILY_USD: "1", MAX_MONTHLY_USD: "1", MAX_TRIAL_USD: "1" });
  const { p, draw, drawing } = await setup();
  await draw({ count: 1 }); await queueIdle();
  const take = (await drawing()).takes[0];
  // What the service returned stays on this computer until the creator says otherwise, like any other picture.
  assert.equal((await draw({ method: "refine", count: 1, parentTakeId: take.id })).data.code, "private");
  assert.equal((await api("PATCH", `${p}/assets/${take.assetId}`, { mayShare: true })).status, 200);
  assert.equal((await draw({ method: "refine", count: 1, parentTakeId: take.id })).status, 200);
  await queueIdle();
  assert.deepEqual(sent, [false, true]);
});

test("queued drawing rechecks permission, selected canon, live mode, and its quote", async t => {
  const { p, id, draw, drawing } = await setup();
  let calls = 0, ceiling = 20_000, release = () => {};
  const waitForDispatch = () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    release = resolve;
    return promise;
  };
  let pause = waitForDispatch();
  t.after(async () => {
    release(); await queueIdle();
    setProvider(null);
    run("DELETE FROM jobs WHERE projectId=?", id);
    for (const k of ["ENABLE_LIVE_AI", "MAX_REQUEST_USD", "MAX_DAILY_USD", "MAX_MONTHLY_USD", "MAX_TRIAL_USD"]) delete process.env[k];
  });
  Object.assign(process.env, { ENABLE_LIVE_AI: "true", MAX_REQUEST_USD: "1", MAX_DAILY_USD: "2", MAX_MONTHLY_USD: "3", MAX_TRIAL_USD: "4" });
  setProvider({
    info: { id: "fake", name: "Fake paid", model: "f1", paid: true, placeholder: false, methods: ["direct"], maxCount: 2 },
    ceiling: () => ceiling, async draw() { calls++; await pause; return { cost: 0, drawn: [] }; },
  });
  const asset = (await api("POST", p + "/assets", png())).data;
  const card = (await api("POST", p + "/cards", { kind: "scene", title: "Scene", body: "A quiet street", status: "canon" })).data;
  const scenarios = [
    { code: "private", change: () => api("PATCH", p + "/assets/" + asset.id, { mayShare: false }) },
    { code: "changed", change: () => api("PATCH", p + "/cards/" + card.id, { body: "A quiet street after dark" }) },
    { code: "live-off", change: () => { process.env.ENABLE_LIVE_AI = "false"; } },
    { code: "changed", change: () => { ceiling += 1; } },
  ];
  for (const [index, scenario] of scenarios.entries()) {
    process.env.ENABLE_LIVE_AI = "true";
    pause = waitForDispatch();
    await api("PATCH", p + "/assets/" + asset.id, { mayShare: true });
    assert.equal((await draw()).status, 200);
    const queued = await draw({ referenceIds: [asset.id], cardIds: [card.id] }, 1);
    assert.equal(queued.status, 200);
    await scenario.change();
    release();
    await queueIdle();
    const result = (await drawing()).jobs.find((job: { id: string }) => job.id === queued.data.id);
    assert.deepEqual([result.status, result.costState, result.errorCode, calls], ["failed", "released", scenario.code, index + 1]);
  }
});

test("drawing cost remains reviewable after a save failure and invalid costs stay held", async t => {
  const { id, draw, drawing } = await setup();
  t.after(() => {
    setProvider(null); run("DELETE FROM jobs WHERE projectId=?", id);
    for (const k of ["ENABLE_LIVE_AI", "MAX_REQUEST_USD", "MAX_DAILY_USD", "MAX_MONTHLY_USD", "MAX_TRIAL_USD"]) delete process.env[k];
  });
  Object.assign(process.env, { ENABLE_LIVE_AI: "true", MAX_REQUEST_USD: "1", MAX_DAILY_USD: "2", MAX_MONTHLY_USD: "3", MAX_TRIAL_USD: "4" });
  let cost = 30_000;
  setProvider({
    info: { id: "fake", name: "Fake paid", model: "f1", paid: true, placeholder: false, methods: ["direct"], maxCount: 2 },
    ceiling: () => 20_000, async draw() { return { cost, drawn: [{ image: Buffer.from("not an image"), tone: 0 }] }; },
  });
  const first = await draw();
  await queueIdle();
  const failed = (await drawing()).jobs.find((job: { id: string }) => job.id === first.data.id);
  assert.deepEqual([failed.status, failed.costState, failed.settled], ["unknown", "settled", 30_000]);
  assert.equal((await draw()).data.code, "over-estimate");
  const settle = "/usage/settle/" + first.data.id;
  for (const usd of [null, "", "0", -0.0000001]) assert.equal((await api("POST", settle, { usd })).status, 400);
  assert.equal((await api("POST", settle, { usd: 0.03 })).status, 200);

  cost = -1;
  const next = await draw();
  assert.equal(next.status, 200);
  await queueIdle();
  const unresolved = (await drawing()).jobs.find((job: { id: string }) => job.id === next.data.id);
  assert.deepEqual([unresolved.costState, unresolved.settled, spending().held], ["unconfirmed", null, 20_000]);
});

test("reopening an existing database keeps its data", () => {
  const db = openDatabase(join(root, "studio.db"));
  assert.ok((db.prepare("SELECT COUNT(*) n FROM projects").get() as { n: number }).n > 0);
  db.close();
});

test("the board remembers where things sit without touching what cards say", async () => {
  const { p } = await setup();
  const note = (await api("POST", `${p}/cards`, { kind: "note", title: "Fog", body: "Fog every night", x: 120.4, y: -80, w: 260, color: "sky" })).data;
  assert.deepEqual([note.x, note.y, note.w, note.color, note.rev], [120, -80, 260, "sky", 1]);
  const plain = (await api("POST", `${p}/cards`, { kind: "character", title: "Rin" })).data;
  assert.deepEqual([plain.x, plain.y, plain.w, plain.color], [null, null, null, ""]);
  // Moving and recolouring is not a new version of the writing.
  const moved = (await api("PATCH", `${p}/cards/${note.id}`, { x: 400, y: 10, color: "rose" })).data;
  assert.deepEqual([moved.x, moved.y, moved.color, moved.rev, moved.body], [400, 10, "rose", 1, "Fog every night"]);
  assert.equal((await api("PATCH", `${p}/cards/${note.id}`, { color: "neon" })).status, 400);
  assert.equal((await api("PATCH", `${p}/cards/${note.id}`, { x: 1e9 })).status, 400);

  const asset = (await api("POST", `${p}/assets`, png())).data;
  const picture = (await api("POST", `${p}/board/items`, { kind: "picture", assetId: asset.id, x: 0, y: 0, w: 240, h: 240 })).data;
  const zone = (await api("POST", `${p}/board/items`, { kind: "zone", label: " Villains ", x: -40, y: -40, w: 600, h: 400 })).data;
  assert.deepEqual([picture.assetId, zone.label, zone.assetId], [asset.id, "Villains", null]);
  assert.equal((await api("POST", `${p}/board/items`, { kind: "picture", assetId: "nope", x: 0, y: 0, w: 240, h: 240 })).status, 404);
  assert.equal((await api("POST", `${p}/board/move`, { cards: [{ id: note.id, x: 5, y: 6 }, { id: plain.id, x: 7, y: 8 }], items: [{ id: zone.id, x: 1, y: 2 }] })).status, 200);
  assert.equal((await api("PATCH", `${p}/board/items/${zone.id}`, { label: "Rivals", w: 700 })).data.label, "Rivals");
  const snap = (await api("GET", p)).data, at = (id: string) => { const c = snap.cards.find((x: { id: string }) => x.id === id); return [c.x, c.y]; };
  assert.deepEqual([at(note.id), at(plain.id)], [[5, 6], [7, 8]]);
  assert.deepEqual(snap.board.map((b: { kind: string; x: number; w: number }) => [b.kind, b.x, b.w]), [["picture", 0, 240], ["zone", 1, 700]]);

  // Another project cannot move or read these.
  const other = await setup();
  await api("POST", `${other.p}/board/move`, { cards: [{ id: note.id, x: 999, y: 999 }], items: [{ id: zone.id, x: 999, y: 999 }] });
  assert.equal((await api("PATCH", `${other.p}/board/items/${zone.id}`, { label: "x" })).status, 404);
  assert.deepEqual(at(note.id), [5, 6]);
  assert.equal((await api("GET", p)).data.board[1].x, 1);

  // A copy keeps the layout and points at its own pictures.
  const copy = (await api("GET", `/projects/${(await api("POST", `${p}/duplicate`)).data.id}`)).data;
  assert.deepEqual(copy.cards.map((c: { x: number }) => c.x).sort(), [5, 7]);
  assert.equal(copy.board.length, 2);
  assert.notEqual(copy.board[0].assetId, asset.id);
  assert.ok(copy.assets.some((a: { id: string }) => a.id === copy.board[0].assetId));
  await api("DELETE", `${p}/board/items/${picture.id}`);
  assert.equal((await api("GET", p)).data.board.length, 1);
});

test("an example story opens as a laid-out board that belongs to the creator", async () => {
  const { SAMPLES } = await import("../src/domain/samples.ts");
  for (const sample of SAMPLES) {
    // Every example is complete: unique keys, links that point at its own cards, nothing stacked on the same spot.
    const keys = sample.cards.map(c => c.key);
    assert.equal(new Set(keys).size, keys.length);
    for (const [from, to] of sample.links) assert.ok(keys.includes(from) && keys.includes(to) && from !== to, `${sample.id}: ${from} to ${to}`);
    assert.equal(new Set(sample.cards.map(c => `${c.x},${c.y}`)).size, keys.length);
    const { data: { id } } = await api("POST", "/projects", { sample: sample.id });
    const snap = (await api("GET", `/projects/${id}`)).data;
    assert.equal(snap.project.title, sample.title);
    assert.equal(snap.cards.length, sample.cards.length);
    assert.equal(snap.links.length, sample.links.length);
    assert.equal(snap.board.length, sample.zones.length);
    assert.ok(snap.cards.every((c: { x: number | null; source: string }) => c.x !== null && c.source === "you"));
    assert.equal(snap.messages.length, 0);
  }
  assert.equal((await api("POST", "/projects", { sample: "nope" })).status, 404);
});
