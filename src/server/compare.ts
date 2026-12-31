import { noProfile } from "../domain/cast.ts";
import { noLook } from "../domain/looks.ts";
import { randomInt, randomUUID } from "node:crypto";
import { Invalid } from "../domain/strip.ts";
import { buildContext, buildTurns, readReply, TASKS, type Reply, type Task } from "../domain/text.ts";
import { CARD_KINDS, SCORES, type Card, type CompareCase, type CompareRun, type CompareSummary } from "../domain/types.ts";
import { beginCall, callEstimate } from "./calls.ts";
import { all, one, run, transaction } from "./db.ts";
import { instructions, instructionSets } from "./instructions.ts";
import { offlineHelper } from "./partner.ts";
import { Refused } from "./spend.ts";
import { textProvider, textProviders } from "./text/index.ts";

type CaseRow = Omit<CompareCase, "cards"> & { cards: string };
const toCase = (r: CaseRow): CompareCase => ({ ...r, cards: JSON.parse(r.cards) });
const field = (v: unknown, max: number, name: string, need = true) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (need && !s) throw new Invalid(`${name} is missing.`);
  if (s.length > max) throw new Invalid(`${name} is too long.`);
  return s;
};
const pick = <T extends string>(v: unknown, list: readonly T[], name: string): T => { if (!list.includes(v as T)) throw new Invalid(`${name} must be one of: ${list.join(", ")}.`); return v as T; };
export function addCases(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw new Invalid("Give a list of 1 to 100 cases.");
  const rows = value.map((raw: Record<string, unknown>, i) => {
    const at = `Case ${i + 1}: `;
    if (!raw || typeof raw !== "object") throw new Invalid(at + "not a case.");
    if (raw.cards !== undefined && !Array.isArray(raw.cards) || Array.isArray(raw.cards) && raw.cards.length > 60) throw new Invalid(at + "cards must be a list of up to 60.");
    return { title: field(raw.title, 200, at + "title"), task: pick(raw.task, TASKS, at + "task"), message: field(raw.message, 20_000, at + "message"), notes: field(raw.notes, 8000, at + "notes", false),
      cards: ((raw.cards ?? []) as Record<string, unknown>[]).map((c, n) => ({ kind: pick(c?.kind, CARD_KINDS, `${at}card ${n + 1} kind`), title: field(c.title, 200, `${at}card ${n + 1} title`), body: field(c.body, 20_000, `${at}card ${n + 1} body`),
        status: c.status === "idea" ? "idea" : "canon", secret: c.secret === true })) };
  });
  transaction(() => rows.forEach((r, i) => run("INSERT INTO compare_cases VALUES(?,?,?,?,?,?,?,NULL)", randomUUID(), r.title, r.task, r.message, JSON.stringify(r.cards), r.notes, Date.now() + i)));
  return rows.length;
}
/** Every model gets exactly the same words. */
function prepare(c: CompareCase, set: string) {
  const cards = c.cards.map((x, i): Card => ({ ...x, id: `case-${i}`, projectId: c.id, sort: i, rev: 1, needsReview: false, source: "you", updatedAt: 0, profile: noProfile }));
  const context = buildContext({ message: c.message, cards, links: [], selection: [], history: [] }), guide = instructions(set, c.task as Task);
  return { cards, context, guide, turns: buildTurns(guide.text, context, c.message) };
}
type Batch = { caseId: string; providerIds: string[]; set: string; repeats: number };
function plan({ caseId, providerIds, set, repeats }: Batch) {
  const row = one<CaseRow>("SELECT id,title,task,message,cards,notes,createdAt FROM compare_cases WHERE id=? AND deletedAt IS NULL", caseId);
  if (!row) throw new Invalid("That case no longer exists.");
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 3) throw new Invalid("Run each model 1 to 3 times.");
  const ids = [...new Set(providerIds)], ready = prepare(toCase(row), set);
  if (!ids.length || ids.some(id => id !== "offline" && !textProvider(id))) throw new Invalid("Choose at least one model.");
  const ceilings = ids.map(id => id === "offline" ? 0 : callEstimate(textProvider(id)!, ready.turns).ceiling);
  return { ids, ready, row, ceiling: ceilings.some(c => c === null) ? null : ceilings.reduce((n: number, c) => n + c! * repeats, 0) };
}
export const estimate = (b: Batch) => { const { ceiling, ready } = plan(b); return { ceiling, sent: ready.context.cards.map(c => c.title), left: ready.context.left }; };

const holder = globalThis as typeof globalThis & { __compare?: Promise<void> };
export const compareIdle = () => holder.__compare ?? Promise.resolve();
export function startRuns(b: Batch & { confirmed: boolean }) {
  const { ids, ready, row } = plan(b), batch = randomUUID();
  if (!b.confirmed && ids.some(id => textProvider(id)?.info.paid)) throw new Refused("confirm", "Confirm the cost before running this.");
  for (const id of ids) { const why = textProvider(id)?.blocked(); if (why) throw new Refused("not-ready", `${textProvider(id)!.info.name} can’t be used yet. ${why}.`); }
  const runs = ids.flatMap(id => Array.from({ length: b.repeats }, () => ({ id: randomUUID(), provider: id })));
  // Shuffled, so neither the order nor the letter gives a model away.
  for (let i = runs.length - 1; i > 0; i--) { const j = randomInt(i + 1); [runs[i], runs[j]] = [runs[j], runs[i]]; }
  transaction(() => runs.forEach((r, i) => run(`INSERT INTO compare_runs(id,batchId,caseId,provider,model,label,instructionSet,instructionHash,status,createdAt) VALUES(?,?,?,?,?,?,?,?,'queued',?)`,
    r.id, batch, row.id, r.provider, textProvider(r.provider)?.info.model ?? "rules", String.fromCharCode(65 + i), b.set, ready.guide.hash, Date.now() + i)));
  holder.__compare = compareIdle().then(async () => { for (const r of runs) await perform(r.id, r.provider, ready, row); }).catch(e => console.error("Compare:", (e as Error).message));
  return { batch };
}
async function perform(id: string, providerId: string, ready: ReturnType<typeof prepare>, row: CaseRow) {
  if (!run("UPDATE compare_runs SET status='running' WHERE id=? AND status='queued'", id).changes) return;
  const finish = (status: string, reply: Reply | null, more: { callId?: string; model?: string; ms?: number; error?: string }) =>
    run("UPDATE compare_runs SET status=?,reply=?,valid=?,callId=?,model=COALESCE(?,model),ms=?,error=? WHERE id=?", status, reply && JSON.stringify(reply), reply ? Number(reply.valid) : null, more.callId ?? null, more.model ?? null, more.ms ?? null, more.error ?? null, id);
  try {
    if (providerId === "offline") {
      const start = Date.now(), r = await offlineHelper.reply({ message: row.message, cards: ready.cards, context: [], story: { look: noLook, laidOut: false } });
      finish("done", { ...r, valid: true, problems: [] }, { ms: Date.now() - start });
      return;
    }
    const call = beginCall({ purpose: "compare", projectId: null, provider: textProvider(providerId)!, turns: ready.turns, key: id, confirmed: true, trace: { cards: [], instructions: ready.guide.hash, task: ready.guide.task } });
    run("UPDATE compare_runs SET callId=? WHERE id=?", call.id, id);
    const r = await call.send();
    if (!r.ok) return void finish("failed", null, { callId: r.id, error: r.message });
    const reply = readReply(r.text, ready.context.cards);
    if (r.cutShort) { reply.valid = false; reply.problems.push("The answer hit its length limit."); }
    finish("done", reply, { callId: r.id, model: r.model, ms: r.ms });
  } catch (error) { finish("failed", null, { error: (error as Error).message.slice(0, 500) }); }
}
export function cancelBatch(batch: string) { run("UPDATE compare_runs SET status='cancelled' WHERE batchId=? AND status='queued'", batch); }
export function rate(id: string, body: Record<string, unknown>) {
  const row = one<{ status: string }>("SELECT status FROM compare_runs WHERE id=?", id);
  if (!row || row.status !== "done") throw new Invalid("Only a finished answer can be rated.");
  const raw = (body.scores ?? {}) as Record<string, unknown>, scores: Record<string, number | null> = {};
  for (const { id: key } of SCORES) { const v = raw[key]; if (v !== null && v !== undefined && !(Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5)) throw new Invalid("Scores go from 1 to 5."); scores[key] = (v as number) ?? null; }
  if (typeof body.accepted !== "boolean") throw new Invalid("Say whether you would use this answer.");
  run("UPDATE compare_runs SET scores=?,accepted=?,notes=?,ratedAt=? WHERE id=?", JSON.stringify(scores), Number(body.accepted), field(body.notes, 4000, "Notes", false), Date.now(), id);
}
/** Showing the names ends the blind test for that round, so it is recorded. */
export const reveal = (batch: string) => { run("UPDATE compare_runs SET revealed=1 WHERE batchId=?", batch); };

type RunRow = Omit<CompareRun, "reply" | "scores" | "valid" | "accepted" | "shown"> & { reply: string | null; scores: string | null; valid: number | null; accepted: number | null; revealed: number; };
export function overview() {
  const cases = all<CaseRow>("SELECT id,title,task,message,cards,notes,createdAt FROM compare_cases WHERE deletedAt IS NULL ORDER BY createdAt").map(toCase);
  const rows = all<RunRow>(`SELECT r.id,r.batchId,r.caseId,r.provider,r.model,r.label,r.instructionSet,r.instructionHash,r.status,r.reply,r.valid,r.ms,r.error,r.scores,r.accepted,r.notes,r.ratedAt,r.revealed,r.createdAt,
    c.settled cost,c.costState,c.inputTokens,c.outputTokens,c.reasoningTokens,c.cachedTokens FROM compare_runs r LEFT JOIN ai_calls c ON c.id=r.callId ORDER BY r.createdAt`);
  const open = new Set(rows.filter(r => !r.revealed && (["queued", "running"].includes(r.status) || r.status === "done" && !r.ratedAt)).map(r => r.batchId));
  const runs = rows.map(({ revealed, ...r }): CompareRun => {
    const shown = !open.has(r.batchId), full = { ...r, reply: r.reply ? JSON.parse(r.reply) : null, scores: r.scores ? JSON.parse(r.scores) : null, valid: r.valid === null ? null : !!r.valid, accepted: r.accepted === null ? null : !!r.accepted, shown, blind: !revealed };
    // Until a round is rated, the page isn't told which model wrote what, or anything that hints at it.
    return shown ? full : { ...full, provider: null, model: null, ms: null, cost: null, costState: null, inputTokens: null, outputTokens: null, reasoningTokens: null, cachedTokens: null, error: r.error && "This one didn’t finish." };
  });
  const groups = new Map<string, CompareRun[]>();
  for (const r of runs) if (r.shown && r.provider && !["queued", "running", "cancelled"].includes(r.status)) { const key = `${r.provider}|${r.instructionSet}|${r.instructionHash}`; groups.set(key, [...groups.get(key) ?? [], r]); }
  const middle = (list: number[]) => { const s = list.sort((a, b) => a - b); return s.length ? s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 : null; };
  const summary = [...groups.values()].map((list): CompareSummary => {
    const rated = list.filter(r => r.ratedAt), accepted = rated.filter(r => r.accepted).length, unknown = list.some(r => r.costState === "unconfirmed" || r.costState === "reserved"), cost = list.reduce((n, r) => n + (r.cost ?? 0), 0);
    return { provider: list[0].provider!, model: list[0].model!, set: list[0].instructionSet, hash: list[0].instructionHash, answers: list.length, finished: list.filter(r => r.status === "done").length, valid: list.filter(r => r.valid).length, rated: rated.length, accepted,
      scores: Object.fromEntries(SCORES.map(({ id }) => { const s = rated.flatMap(r => r.scores?.[id] ?? []); return [id, s.length ? s.reduce((a, b) => a + b, 0) / s.length : null]; })), ms: middle(list.flatMap(r => r.ms ?? [])),
      cost, costUnknown: unknown, perAccepted: accepted && !unknown ? Math.round(cost / accepted) : null, outputTokens: middle(list.flatMap(r => r.outputTokens ?? [])), reasoningTokens: middle(list.flatMap(r => r.reasoningTokens ?? [])) };
  });
  return { cases, runs, summary, sets: instructionSets(), models: [{ id: "offline", name: "Offline helper", company: "", model: "rules", paid: false, blocked: null as string | null, terms: "" }, ...textProviders().map(p => ({ ...p.info, blocked: p.blocked() }))] };
}
