import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { buildContext, buildTurns, callCeiling, readReply, taskFor, usageCost } from "../src/domain/text.ts";
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Card, CardKind } from "../src/domain/types.ts";

const dir = mkdtempSync(join(tmpdir(), "manga-text-"));
process.env.MANGA_STUDIO_DATA = join(dir, "main");
const { handle } = await import("../src/server/api.ts");
const { compareIdle } = await import("../src/server/compare.ts");
const { spending } = await import("../src/server/spend.ts");
const { all, run } = await import("../src/server/db.ts");

// A stand-in for both services. It answers in their documented shapes.
type Seen = { path: string; key: string; body: Record<string, any> };
const seen: Seen[] = [];
let mode: "ok" | "bad-json" | "500" | "429" | "hang" | "no-usage" | "huge" | "cut" | "leak" | "bad-metering" = "ok", said: object = {};
const server = createServer((req, res) => {
  let raw = ""; req.on("data", d => raw += d); req.on("end", () => {
    const json = (code: number, v: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(v)); };
    if (req.method === "GET") return req.headers.authorization === "Bearer test-key" ? json(200, req.url === "/tg/models" ? [{ id: "other/model" }] : { id: "gpt-6-luna" }) : json(401, { error: { message: "Bad key test-key" } });
    seen.push({ path: req.url!, key: req.headers.authorization!, body: JSON.parse(raw) });
    if (mode === "hang") return;
    if (mode === "500") return json(500, { error: "secret prompt text" });
    if (mode === "429") return json(429, { error: { message: "secret prompt text" } });
    const text = mode === "bad-json" ? '{"reply": "unfin' : JSON.stringify(said), out = mode === "huge" ? 9_000_000 : 200;
    if (req.url === "/oa/responses") return json(200, { model: "gpt-6-luna", status: mode === "cut" ? "incomplete" : "completed", output: [{ type: "reasoning", content: [] }, { type: "message", content: [{ type: "output_text", text }] }],
      ...(mode === "no-usage" ? {} : { usage: { input_tokens: mode === "bad-metering" ? -1 : 1000, output_tokens: out, input_tokens_details: { cached_tokens: 400, cache_write_tokens: 100 }, output_tokens_details: { reasoning_tokens: 50 } } }) });
    json(200, { model: "zai-org/GLM-5.3-Flash", choices: [{ finish_reason: "stop", message: { reasoning_content: "PRIVATE THOUGHTS", content: text } }], usage: { prompt_tokens: 1000, completion_tokens: 300, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 120 } } });
  });
});
const on = { ENABLE_LIVE_AI: "true", MAX_REQUEST_USD: ".05", MAX_DAILY_USD: "1", MAX_MONTHLY_USD: "2", MAX_TRIAL_USD: "5", OPENAI_API_KEY: "test-key", TOGETHER_API_KEY: "test-key" };
before(async () => { await new Promise<void>(r => server.listen(0, "127.0.0.1", r)); const port = (server.address() as { port: number }).port; process.env.OPENAI_BASE_URL = `http://127.0.0.1:${port}/oa`; process.env.TOGETHER_BASE_URL = `http://127.0.0.1:${port}/tg`; });
beforeEach(() => { seen.length = 0; mode = "ok"; said = { reply: "Hello.", proposals: [] }; Object.assign(process.env, on); delete process.env.TEXT_TIMEOUT_MS; run("DELETE FROM ai_calls"); });
after(() => { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true }); });

const call = async (method: string, path: string, body?: unknown) => { const r = await handle(new Request("http://127.0.0.1:3000/api" + path, { method, headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, data: await r.json() as any }; };
const start = async (partnerId = "luna") => { const { data } = await call("POST", "/projects", { title: "T" }), p = `/projects/${data.id}`; const r = await call("PATCH", p, { partnerId, allow: true }); assert.equal(r.status, 200, JSON.stringify(r.data)); return p; };
const add = async (p: string, kind: CardKind, title: string, body: string, more = {}) => (await call("POST", p + "/cards", { kind, title, body, ...more })).data as Card;
const calls = () => all<Record<string, any>>("SELECT * FROM ai_calls ORDER BY createdAt");

const card = (id: string, kind: CardKind, title: string, body: string, status: "canon" | "idea" = "canon", secret = false): Card => ({ id, projectId: "p", kind, title, body, status, secret, sort: 0, rev: 1, needsReview: false, source: "you", updatedAt: 0 });
test("context is chosen by priority, and what was left out is listed", () => {
  const cards = [card("a", "character", "Ines", "Repairs clocks."), card("b", "world", "Lighthouse", "Dark since the war."), card("c", "premise", "Premise", "A door opens at night."), card("d", "character", "Tomas", "Her brother.", "idea"), card("e", "world", "Market", "Sells fish."), card("f", "note", "Twist", "Tomas built the door.", "canon", true)];
  const c = buildContext({ message: "What would Ines do next?", cards, links: [{ id: "l", fromId: "a", toId: "b", label: "" }], selection: [{ type: "card", id: "a", label: "Ines" }], history: [] });
  assert.deepEqual(c.cards.map(x => [x.id, x.why]), [["a", "selected"], ["b", "linked, in canon"], ["c", "premise"]]);
  assert.deepEqual(c.left.map(x => x.title), ["Tomas", "Market", "Twist"]);
  const words = buildTurns("RULES", buildContext({ message: "Ask Tomas about the door", cards, links: [], selection: [], history: [] }), "Ask Tomas about the door").at(-1)!.content;
  assert.match(words, /DRAFT IDEA \| Tomas/); assert.match(words, /HIDDEN: the main character does not know this \| Twist/);
});
test("a large project stays inside the size limit", () => {
  const cards = Array.from({ length: 200 }, (_, i) => card("c" + i, "world", "Harbour " + i, "harbour ".repeat(900)));
  const c = buildContext({ message: "harbour", cards, links: [], selection: cards.slice(0, 20).map(x => ({ type: "card", id: x.id, label: x.title })), history: Array.from({ length: 200 }, (_, i) => ({ id: "m" + i, projectId: "p", role: i % 2 ? "partner" : "you", text: "x".repeat(3000), context: [], proposals: [], at: i })) });
  assert.ok(c.chars < 36_000); assert.ok(c.left.some(x => x.why === "no room")); assert.equal(c.turns[0].role, "user");
});
test("answers are treated as untrusted", () => {
  const cards = [{ ref: "C1", id: "real", kind: "character" as const, title: "Ines", body: "Old" }, { ref: "C2", id: "scene", kind: "scene" as const, title: "S", body: "" }];
  const r = readReply(JSON.stringify({ reply: "Hi", proposals: [
    { type: "card", kind: "character", ref: null, title: "New", body: "Text", beats: [], id: "evil", state: "accepted" }, { type: "revise", ref: "C1", title: "Ines", body: "New", beats: [] }, { type: "revise", ref: "C9", title: "x", body: "y" },
    { type: "card", kind: "weapon", title: "x", body: "y" }, { type: "sequence", ref: "C2", title: "Seq", beats: [{ brief: "A", size: "giant", says: [{ text: "Hey", kind: "shout" }] }, { brief: "" }] }, { type: "delete", ref: "C1" }] }), cards);
  assert.deepEqual(r.proposals.map(p => p.type), ["card", "revise", "sequence"]); assert.equal(r.problems.length, 3); assert.equal(r.valid, false);
  assert.ok(r.proposals.every(p => p.state === "open" && p.id !== "evil")); assert.equal((r.proposals[1] as any).cardId, "real"); assert.equal((r.proposals[2] as any).sceneId, "scene"); assert.equal((r.proposals[2] as any).beats.length, 1);
  assert.deepEqual(readReply('{"reply": "unfin', cards).text, ""); assert.equal(readReply("```json\n{\"reply\":\"ok\",\"proposals\":[]}\n```", cards).valid, true);
});
test("cost arithmetic", () => {
  const luna = { input: .1, cached: .01, cacheWrite: .125, output: .5 };
  assert.equal(usageCost({ input: 1000, cached: 400, cacheWrite: 100, output: 200, reasoning: 50 }, luna), Math.ceil(50 + 4 + 12.5 + 100)); assert.equal(callCeiling(8000, 4000, luna), 3000);
  assert.equal(taskFor("Storyboard this scene", []), "sequence"); assert.equal(taskFor("Does Ines know about the door?", []), "continuity");
});

test("both services get the right request, and the answer is priced and recorded", async () => {
  for (const [id, path, cost] of [["luna", "/oa/responses", 167], ["glm-flash", "/tg/chat/completions", 300]] as const) {
    run("DELETE FROM ai_calls"); seen.length = 0;
    const p = await start(id), ines = await add(p, "character", "Ines", "Repairs clocks.", { status: "canon" }); await add(p, "world", "Unrelated place", "Far away.");
    said = { reply: "Try this.", proposals: [{ type: "revise", kind: null, ref: "C1", title: "Ines", body: "Repairs old clocks.", beats: [] }] };
    const { status, data } = await call("POST", p + "/messages", { text: "Improve Ines", context: [] });
    assert.equal(status, 200); assert.equal(data[0].text, "Try this."); assert.equal(data[0].proposals[0].cardId, ines.id); assert.equal(data[0].meta.via.cost, cost);
    assert.equal(seen.length, 1); assert.equal(seen[0].path, path); const sent = seen[0].body, all = JSON.stringify(sent);
    assert.ok(all.includes("Repairs clocks.")); assert.ok(!all.includes("Far away.")); assert.ok(!all.includes(ines.id), "internal ids stay here");
    if (id === "luna") { assert.equal(sent.store, false); assert.equal(sent.max_output_tokens, 4000); assert.equal(sent.text.format.strict, true); } else { assert.equal(sent.max_tokens, 4000); assert.equal(sent.reasoning_effort, "low"); assert.ok(!JSON.stringify((await call("GET", p)).data).includes("PRIVATE THOUGHTS")); }
    const [row] = calls(); assert.equal(row.status, "succeeded"); assert.equal(row.settled, cost); assert.ok(row.reserved >= cost); assert.equal(row.costState, "settled"); assert.ok(!JSON.stringify(row).includes("clocks"), "no story text in the record"); assert.equal(spending().daily, cost);
    assert.equal((await call("GET", p)).data.cards.find((c: Card) => c.id === ines.id).body, "Repairs clocks.", "nothing changes without approval");
  }
});
test("nothing is sent without permission, a key, the switch and a limit", async () => {
  const { data } = await call("POST", "/projects", { idea: "A secret idea" }), p = `/projects/${data.id}`;
  assert.equal(seen.length, 0, "starting a project sends nothing");
  assert.equal((await call("PATCH", p, { partnerId: "luna" })).data.code, "consent");
  await call("PATCH", p, { partnerId: "luna", allow: true });
  for (const [key, value, code] of [["ENABLE_LIVE_AI", "false", ""], ["MAX_TRIAL_USD", "0", ""], ["MAX_REQUEST_USD", ".0001", ""], ["MAX_DAILY_USD", "nonsense", ""], ["OPENAI_API_KEY", "", "not-ready"]]) {
    Object.assign(process.env, on, { [key]: value }); const r = await call("POST", p + "/messages", { text: "Hi", context: [] });
    assert.equal(r.status, 409, key); if (code) assert.equal(r.data.code, code);
  }
  Object.assign(process.env, on);
  await call("PATCH", p, { partnerId: "offline", allow: false, revoke: "luna" });
  assert.deepEqual((await call("GET", p)).data.project.allowed, []); assert.equal((await call("PATCH", p, { partnerId: "luna" })).data.code, "consent");
  assert.equal(seen.length, 0); assert.equal(calls().length, 0);
  const copy = await start(); const made = await call("POST", copy + "/duplicate"); assert.deepEqual((await call("GET", `/projects/${made.data.id}`)).data.project.allowed, []);
});
test("a certain refusal releases the money, an uncertain one keeps it on hold", async () => {
  const p = await start(); mode = "429";
  let r = await call("POST", p + "/messages", { text: "Hi", context: [] });
  assert.equal(r.data[0].meta.problem.held, false); assert.equal(calls()[0].costState, "released"); assert.equal(spending().held, 0); assert.ok(!JSON.stringify([r.data, calls()]).includes("secret prompt"));
  mode = "500"; r = await call("POST", p + "/messages", { text: "Hi", context: [], again: true });
  assert.equal(r.data[0].meta.problem.held, true); assert.equal(seen.length, 2, "never retried by itself"); const held = calls()[1]; assert.equal(held.costState, "unconfirmed"); assert.equal(spending().daily, held.reserved);
  assert.equal((await call("GET", p)).data.messages.filter((m: any) => m.role === "you").length, 1, "trying again doesn’t repeat the message"); assert.equal(JSON.stringify(seen[1].body).split("message\\nHi").length, 2);
  mode = "hang"; process.env.TEXT_TIMEOUT_MS = "50"; r = await call("POST", p + "/messages", { text: "Hi", context: [], again: true }); assert.equal(r.data[0].meta.problem.code, "timeout"); assert.equal(calls()[2].costState, "unconfirmed");
  await call("POST", `/usage/settle/${held.id}`, { usd: 0 }); assert.equal(calls()[1].costState, "settled");
  mode = "ok"; r = await call("POST", p + "/messages", { text: "Hi", context: [], again: true, offline: true }); assert.equal(r.data[0].meta.via.name, "Offline helper"); assert.equal(seen.length, 3);
});
test("invalid token metering holds the reservation", async () => {
  const p = await start();
  mode = "bad-metering";
  assert.equal((await call("POST", p + "/messages", { text: "Hi", context: [] })).status, 200);
  assert.deepEqual([calls()[0].costState, calls()[0].settled, calls()[0].inputTokens], ["unconfirmed", null, null]);
  assert.ok(spending().held > 0);
});

test("stopping an answer keeps its cost on hold", async () => {
  const p = await start(); mode = "hang"; const wait = call("POST", p + "/messages", { text: "Hi", context: [] });
  while (!seen.length) await new Promise(r => setTimeout(r, 5));
  assert.equal((await call("GET", p)).data.answering, true); assert.equal((await call("POST", p + "/messages", { text: "Two", context: [] })).data.code, "busy");
  await call("POST", p + "/messages/stop"); assert.equal((await wait).data[0].meta.problem.code, "stopped"); assert.equal(calls()[0].costState, "unconfirmed");
});
test("the same request counts once, an overrun blocks, unread answers are paid but not shown", async () => {
  const p = await start(), key = "once"; await call("POST", p + "/messages", { text: "Hi", context: [], key }); assert.equal((await call("POST", p + "/messages", { text: "Hi", context: [], key })).data.code, "repeat"); assert.equal(seen.length, 1);
  mode = "bad-json"; const r = await call("POST", p + "/messages", { text: "Hi", context: [] }); assert.equal(r.data[0].meta.problem.code, "unreadable"); assert.ok(!r.data[0].text.includes("unfin")); assert.equal(calls()[1].costState, "settled");
  mode = "no-usage"; await call("POST", p + "/messages", { text: "Hi", context: [] }); assert.equal(calls()[2].costState, "unconfirmed");
  mode = "huge"; await call("POST", p + "/messages", { text: "Hi", context: [] }); assert.equal(calls()[3].errorCode, "over-estimate");
  Object.assign(process.env, { MAX_DAILY_USD: "99", MAX_MONTHLY_USD: "99", MAX_TRIAL_USD: "99" }); assert.equal((await call("POST", p + "/messages", { text: "Hi", context: [] })).data.code, "over-estimate");
});
test("the preview is exactly what is sent", async () => {
  const p = await start(); await add(p, "character", "Ines", "Repairs clocks."); const body = { text: "Tell me about Ines", context: [] }, look = (await call("POST", p + "/preview", body)).data;
  assert.equal(seen.length, 0); assert.ok(look.ceiling > 0); await call("POST", p + "/messages", body);
  assert.ok(seen[0].body.input.every((t: any) => look.words.includes(t.content))); assert.equal(calls()[0].reserved, look.ceiling); assert.equal(JSON.parse(calls()[0].trace).instructions, look.hash);
  assert.ok((await call("GET", `/instructions/${look.hash}`)).data.text.includes("creative partner"));
});
test("connection check, and an address that isn’t this computer is refused", async () => {
  assert.equal((await call("POST", "/usage/check/luna")).status, 200); assert.match((await call("POST", "/usage/check/glm-flash")).data.error, /doesn’t list/);
  process.env.OPENAI_API_KEY = "wrong"; const r = await call("POST", "/usage/check/luna"); assert.equal(r.status, 409); assert.ok(!JSON.stringify(r.data).includes("wrong")); assert.ok(!JSON.stringify((await call("GET", "/usage")).data).includes("test-key"));
  const { baseUrl } = await import("../src/server/text/http.ts"); process.env.BAD = "https://example.com"; assert.throws(() => baseUrl("BAD", "x"));
});
test("comparison: same words, blind until rated, then totals", async () => {
  await call("POST", "/compare/cases", { cases: [{ title: "Case", task: "story", message: "What next for Ines?", notes: "Only for me", cards: [{ kind: "character", title: "Ines", body: "Repairs clocks.", status: "canon", secret: false }] }] });
  let view = (await call("GET", "/compare")).data; const caseId = view.cases[0].id, body = { caseId, providerIds: ["luna", "glm-flash", "offline"], set: "starter", repeats: 1 };
  assert.equal((await call("POST", "/compare/runs", body)).data.code, "confirm"); assert.equal(seen.length, 0);
  assert.ok((await call("POST", "/compare/estimate", body)).data.ceiling > 0); await call("POST", "/compare/runs", { ...body, confirmed: true }); await compareIdle();
  assert.equal(seen.length, 2); assert.ok(!JSON.stringify(seen).includes("Only for me")); const a = seen.find(s => s.path.startsWith("/oa"))!.body.input, b = seen.find(s => s.path.startsWith("/tg"))!.body.messages; assert.deepEqual(a, b);
  view = (await call("GET", "/compare")).data; assert.equal(view.runs.length, 3); assert.ok(view.runs.every((r: any) => r.provider === null && r.model === null && r.cost === null && r.ms === null)); assert.equal(view.summary.length, 0);
  for (const r of view.runs) assert.equal((await call("POST", `/compare/runs/${r.id}/rate`, { scores: { creative: 4, canon: 5 }, accepted: true, notes: "" })).status, 200);
  view = (await call("GET", "/compare")).data; const luna = view.summary.find((s: any) => s.provider === "luna"); assert.equal(luna.perAccepted, 167); assert.equal(luna.scores.creative, 4); assert.equal(luna.scores.visual, null); assert.equal(view.runs[0].blind, true);
  assert.equal((await call("POST", "/compare/cases", { cases: [{ title: "x", task: "nope", message: "y" }] })).status, 400); assert.equal((await call("POST", `/compare/runs/${view.runs[0].id}/rate`, { scores: { creative: 9 }, accepted: true })).status, 400);
  mode = "429"; await call("POST", "/compare/runs", { ...body, providerIds: ["luna"], confirmed: true }); await compareIdle(); view = (await call("GET", "/compare")).data; assert.equal(view.summary.find((s: any) => s.provider === "luna").answers, 2, "a failed answer still counts");
});
test("older projects are copied before they are upgraded", async () => {
  const { migrations, openDatabase } = await import("../src/server/db.ts"), at = join(dir, "old.db"), old = new DatabaseSync(at);
  old.exec(migrations[0] + "; PRAGMA user_version=1; INSERT INTO projects(id,title,createdAt,updatedAt) VALUES('a','Kept',1,1);"); old.close();
  const next = openDatabase(at); assert.deepEqual({ ...next.prepare("SELECT title,partnerId,allowed FROM projects").get() }, { title: "Kept", partnerId: "offline", allowed: "[]" });
  // Cards made before the board existed have no place yet, and the board starts empty.
  next.exec("INSERT INTO cards(id,projectId,kind,title,body,status,sort,source,updatedAt) VALUES('c','a','note','t','b','idea',1,'you',1)");
  assert.deepEqual({ ...next.prepare("SELECT x,y,w,color FROM cards").get() }, { x: null, y: null, w: null, color: "" });
  assert.equal(next.prepare("SELECT COUNT(*) n FROM board_items").get()!.n, 0); next.close();
  const copy = new DatabaseSync(`${at}.before-v${migrations.length}`); assert.equal(copy.prepare("PRAGMA user_version").get()!.user_version, 1); assert.equal(copy.prepare("SELECT title FROM projects").get()!.title, "Kept"); copy.close();
});
