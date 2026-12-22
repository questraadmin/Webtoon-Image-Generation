import { randomUUID } from "node:crypto";
import { checkBudget } from "../domain/budget.ts";
import { callCeiling, REPLY_SCHEMA, usageCost, type Turn, type Usage } from "../domain/text.ts";
import type { AiCall } from "../domain/types.ts";
import { all, one, run, transaction } from "./db.ts";
import { ProviderRefused } from "./providers/types.ts";
import { caps, isCost, liveEnabled, overran, Refused, spending } from "./spend.ts";
import type { TextProvider } from "./text/types.ts";

export type CallSpec = { purpose: "chat" | "compare"; projectId: string | null; provider: TextProvider; turns: Turn[]; key: string; confirmed: boolean;
  /** Which cards were sent and at what version, and which instructions. Never their words. */
  trace: { cards: { id: string; rev: number }[]; instructions: string; task: string } };
export type CallResult = { id: string; ok: true; text: string; model: string; cost: number | null; ms: number; usage: Usage | null; cutShort: boolean } | { id: string; ok: false; code: string; message: string; held: boolean };

const aborts = new Map<string, AbortController>();
const LIMIT_MS = () => Number(process.env.TEXT_TIMEOUT_MS ?? 120_000), MAX_BYTES = 200_000;

export function callEstimate(provider: TextProvider, turns: Turn[]) {
  const bytes = Buffer.byteLength(JSON.stringify(turns)) + Buffer.byteLength(JSON.stringify(REPLY_SCHEMA));
  return { bytes, ceiling: !provider.info.paid ? 0 : provider.price ? callCeiling(bytes, provider.maxOutput, provider.price) : null };
}
/**
 * Check every rule and set the money aside, all in one step. Throws before anything
 * is sent. The returned function sends it, once.
 */
export function beginCall(spec: CallSpec): { id: string; ceiling: number; send: () => Promise<CallResult> } {
  const { provider } = spec, { info } = provider, id = randomUUID();
  const reason = provider.blocked();
  if (reason) throw new Refused("not-ready", `${info.name} can’t be used yet. ${reason}.`);
  const { bytes, ceiling } = callEstimate(provider, spec.turns);
  if (bytes > MAX_BYTES) throw new Refused("too-long", "That is too much to send at once. Share fewer cards or shorten the message.");
  transaction(() => {
    if (one("SELECT 1 FROM ai_calls WHERE idempotencyKey=?", spec.key)) throw new Refused("repeat", "That message was already sent.");
    if (spec.projectId && one("SELECT 1 FROM ai_calls WHERE projectId=? AND purpose='chat' AND status='running'", spec.projectId)) throw new Refused("busy", "The partner is still answering your last message.");
    if (info.paid && !spec.confirmed) throw new Refused("confirm", `Allow messages to be sent to ${info.company} first.`);
    if (info.paid && overran()) throw new Refused("over-estimate", "An earlier request cost more than its limit. Review it on the usage page first.");
    const refusal = checkBudget(ceiling, info.paid, liveEnabled(), caps(), spending());
    if (refusal) throw new Refused(refusal.code, refusal.message);
    run(`INSERT INTO ai_calls(id,projectId,purpose,provider,model,effort,status,idempotencyKey,costState,reserved,trace,createdAt) VALUES(?,?,?,?,?,?,'running',?,?,?,?,?)`,
      id, spec.projectId, spec.purpose, info.id, info.model, provider.effort, spec.key, info.paid ? "reserved" : "none", ceiling ?? 0, JSON.stringify(spec.trace), Date.now());
  });
  return { id, ceiling: ceiling ?? 0, send: () => send(id, spec, ceiling ?? 0) };
}
async function send(id: string, spec: CallSpec, reserved: number): Promise<CallResult> {
  const { provider } = spec, abort = new AbortController(), start = Date.now();
  let late = false;
  const timer = setTimeout(() => { late = true; abort.abort(); }, LIMIT_MS());
  aborts.set(id, abort);
  try {
    const answer = await provider.send({ turns: spec.turns, schema: REPLY_SCHEMA, maxOutput: provider.maxOutput, effort: provider.effort }, abort.signal);
    const ms = Date.now() - start, u = answer.usage;
    const reported = !provider.info.paid ? 0 : u && provider.price ? usageCost(u, provider.price) : null;
    const cost = isCost(reported) ? reported : null;
    run(`UPDATE ai_calls SET status='succeeded',model=?,settled=?,costState=?,errorCode=?,inputTokens=?,cachedTokens=?,cacheWriteTokens=?,outputTokens=?,reasoningTokens=?,endedAt=? WHERE id=?`, answer.model, cost,
      !provider.info.paid ? "none" : cost === null ? "unconfirmed" : "settled", cost !== null && cost > reserved ? "over-estimate" : null, u?.input ?? null, u?.cached ?? null, u?.cacheWrite ?? null, u?.output ?? null, u?.reasoning ?? null, start + ms, id);
    return { id, ok: true, text: answer.text, model: answer.model, cost, ms, usage: u, cutShort: answer.cutShort };
  } catch (error) {
    const certain = error instanceof ProviderRefused, code = certain ? error.code : late ? "timeout" : abort.signal.aborted ? "stopped" : "lost";
    const message = certain ? error.message : late ? `${provider.info.name} took too long to answer.` : code === "stopped" ? "You stopped this." : `Contact with ${provider.info.company} was lost.`;
    const held = provider.info.paid && !certain;
    run("UPDATE ai_calls SET status=?,error=?,errorCode=?,costState=?,endedAt=? WHERE id=?", certain ? "failed" : code === "stopped" ? "cancelled" : "unknown", message, code, !provider.info.paid ? "none" : certain ? "released" : "unconfirmed", Date.now(), id);
    return { id, ok: false, code, message, held };
  } finally { clearTimeout(timer); aborts.delete(id); }
}
export const stopCalls = (projectId: string) => { for (const { id } of all<{ id: string }>("SELECT id FROM ai_calls WHERE projectId=? AND status='running'", projectId)) aborts.get(id)?.abort(); };
export const stopCall = (id: string) => aborts.get(id)?.abort();
export const listCalls = () => all<AiCall & { trace: string }>("SELECT id,projectId,purpose,provider,model,effort,status,error,errorCode,costState,reserved,settled,inputTokens,cachedTokens,cacheWriteTokens,outputTokens,reasoningTokens,trace,createdAt,endedAt FROM ai_calls ORDER BY createdAt DESC LIMIT 300").map(c => ({ ...c, trace: JSON.parse(c.trace) }) as AiCall);
