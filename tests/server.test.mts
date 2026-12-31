import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { deflateSync, crc32 } from "node:zlib";

const root = mkdtempSync(join(tmpdir(), "manga-studio-"));
process.env.MANGA_STUDIO_PICTURES = "blocks"; process.env.MANGA_STUDIO_PARTNER = "offline";
process.env.MANGA_STUDIO_DATA = root;
process.env.PLACEHOLDER_DELAY_MS = "5";
const { handle } = await import("../src/server/api.ts");
const { run, one, openDatabase } = await import("../src/server/db.ts");
const { queueIdle } = await import("../src/server/jobs.ts");
const { spending } = await import("../src/server/spend.ts");
const { setProvider } = await import("../src/server/providers/index.ts");
const { ProviderRefused } = await import("../src/server/providers/types.ts");
const { newPanel, newSequence } = await import("../src/domain/strip.ts");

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
  assert.equal(snap.project.title, "A lighthouse keeper hears the sea speak");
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

test("a duplicate is complete and independent", async () => {
  const { p, chapterId, doc } = await setup();
  const asset = (await api("POST", `${p}/assets`, png())).data;
  doc.sequences[0].panels[0].assetId = asset.id;
  assert.equal((await api("PUT", `${p}/chapters/${chapterId}`, { rev: 2, doc })).status, 200);
  const hero = (await api("POST", `${p}/cards`, { kind: "character", title: "Ren" })).data;
  await api("POST", `${p}/refs`, { assetId: asset.id, cardId: hero.id, role: "sheet" });
  const { data: { id } } = await api("POST", `${p}/duplicate`), copy = (await api("GET", `/projects/${id}`)).data;
  assert.equal(copy.references[0].cardId, copy.cards[0].id);
  assert.notEqual(copy.cards[0].id, hero.id);
  const strip = (await api("GET", `/projects/${id}/chapters/${copy.project.chapterId}`)).data.doc;
  assert.equal(strip.sequences[0].panels[0].assetId, copy.assets[0].id);
  await api("PATCH", p, { status: "trashed" });
  assert.equal((await api("DELETE", p, { confirm: "wrong" })).status, 400);
  assert.equal((await api("DELETE", p, { confirm: "Test story" })).status, 200);
  assert.deepEqual((await api("GET", `/assets/${copy.assets[0].id}`)).data, png());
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
