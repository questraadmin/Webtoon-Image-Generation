import { randomUUID } from "node:crypto";
import { checkBudget } from "../domain/budget.ts";
import { Invalid } from "../domain/strip.ts";
import type { DrawRequest, Job } from "../domain/types.ts";
import { all, one, run, transaction } from "./db.ts";
import { imageProvider } from "./providers/index.ts";
import { ProviderRefused } from "./providers/types.ts";
import { readAsset, saveAsset } from "./assets.ts";
import { caps, liveEnabled, overran, Refused, spending } from "./spend.ts";

type Row = Omit<Job, "request"> & { request: string; idempotencyKey: string };
export const toJob = ({ idempotencyKey: _key, ...row }: Row): Job => { void _key; return { ...row, request: JSON.parse(row.request) }; };

export type NewJob = { projectId: string; chapterId: string; panelId: string; key: string; confirmed: boolean; request: DrawRequest };

export function createJob(input: NewJob): Job {
  const provider = imageProvider(), { info } = provider;
  if (!info.methods.includes(input.request.method)) throw new Refused("unsupported", `${info.name} can’t do that kind of drawing.`);
  if (input.request.count > info.maxCount) throw new Refused("unsupported", `${info.name} makes up to ${info.maxCount} takes at a time.`);
  const job = transaction(() => {
    const same = one<Row>("SELECT * FROM jobs WHERE idempotencyKey=?", input.key);
    if (same) return { row: same, fresh: false };
    if (one("SELECT 1 FROM jobs WHERE panelId=? AND status IN ('queued','running')", input.panelId)) {
      throw new Refused("busy", "This picture is already being drawn.");
    }
    const ceiling = info.paid ? provider.ceiling(input.request) : 0;
    if (info.paid && !input.confirmed) throw new Refused("confirm", "Confirm the cost before sending.");
    if (info.paid && overran()) {
      throw new Refused("over-estimate", "An earlier request cost more than its estimate. Review it on the usage page first.");
    }
    const refusal = checkBudget(ceiling, info.paid, liveEnabled(), caps(), spending());
    if (refusal) throw new Refused(refusal.code, refusal.message);
    if (!info.placeholder) {
      const parent = input.request.parentTakeId
        ? one<{ assetId: string | null }>("SELECT assetId FROM takes WHERE id=? AND projectId=?", input.request.parentTakeId, input.projectId)?.assetId : null;
      for (const id of [...input.request.referenceIds, ...(parent ? [parent] : [])]) {
        if (!one("SELECT 1 FROM assets WHERE id=? AND projectId=? AND (mayShare=1 OR source='generated')", id, input.projectId)) {
          throw new Refused("private", "One of these pictures is private. Allow it to be sent before using it.");
        }
      }
    }
    const id = randomUUID();
    run(`INSERT INTO jobs(id,projectId,chapterId,panelId,idempotencyKey,provider,model,status,request,costState,reserved,createdAt)
      VALUES(?,?,?,?,?,?,?,'queued',?,?,?,?)`, id, input.projectId, input.chapterId, input.panelId, input.key, info.id, info.model,
      JSON.stringify(input.request), info.paid ? "reserved" : "none", ceiling ?? 0, Date.now());
    return { row: one<Row>("SELECT * FROM jobs WHERE id=?", id)!, fresh: true };
  });
  if (job.fresh) enqueue(job.row.id);
  return toJob(job.row);
}

// One request at a time. Never parallel, never retried.
const state = globalThis as typeof globalThis & { __drawQueue?: Promise<void>; __drawAbort?: Map<string, AbortController> };
const aborts = () => state.__drawAbort ??= new Map();
function enqueue(id: string) {
  state.__drawQueue = (state.__drawQueue ?? Promise.resolve()).then(() => perform(id)).catch(error => console.error("Draw queue:", (error as Error).message));
}
export const queueIdle = () => state.__drawQueue ?? Promise.resolve();

async function perform(id: string) {
  if (!run("UPDATE jobs SET status='running', startedAt=? WHERE id=? AND status='queued'", Date.now(), id).changes) return;
  const job = toJob(one<Row>("SELECT * FROM jobs WHERE id=?", id)!);
  const { projectId, request } = job;
  const abort = new AbortController();
  aborts().set(id, abort);
  let sent = false;
  try {
    const provider = imageProvider();
    if (provider.info.id !== job.provider) throw new ProviderRefused("changed", "The image service changed before this started.");
    const source = (assetId: string) => {
      const asset = one<{ mime: string }>("SELECT mime FROM assets WHERE id=? AND projectId=?", assetId, projectId);
      if (!asset) throw new ProviderRefused("missing", "A picture this request needs was deleted.");
      return { id: assetId, mime: asset.mime, bytes: () => readAsset(assetId, projectId).then(a => a.bytes) };
    };
    const parentAsset = request.parentTakeId
      ? one<{ assetId: string | null }>("SELECT assetId FROM takes WHERE id=? AND projectId=?", request.parentTakeId, projectId)?.assetId : null;
    const input = { ...request, references: request.referenceIds.map(source), parent: parentAsset ? source(parentAsset) : null,
      facts: request.cardIds.flatMap(cardId => all<{ kind: string; title: string; body: string }>(
        "SELECT kind,title,body FROM cards WHERE id=? AND projectId=? AND deletedAt IS NULL AND status='canon'", cardId, projectId)) };
    sent = true;
    const result = await provider.draw(input, abort.signal);
    // Record the money first. A problem saving pictures must not hide a charge.
    if (provider.info.paid) {
      const over = result.cost !== null && result.cost > job.reserved;
      run("UPDATE jobs SET settled=?, costState=?, errorCode=?, model=? WHERE id=?", result.cost,
        result.cost === null ? "unconfirmed" : "settled", over ? "over-estimate" : null, result.model ?? job.model, id);
    }
    const saved: { assetId: string | null; tone: number }[] = [];
    for (const drawn of result.drawn) saved.push({ tone: drawn.tone,
      assetId: drawn.image ? (await saveAsset(projectId, drawn.image, `Take ${saved.length + 1}`, "generated")).id : null });
    transaction(() => {
      for (const take of saved) run(`INSERT INTO takes(id,projectId,panelId,jobId,assetId,tone,source,rough,status,createdAt) VALUES(?,?,?,?,?,?,?,?,'new',?)`,
        randomUUID(), projectId, job.panelId, id, take.assetId, take.tone, take.assetId ? "generated" : "placeholder", request.method === "rough" ? 1 : 0, Date.now());
      run("UPDATE jobs SET status='succeeded', endedAt=? WHERE id=?", Date.now(), id);
    });
  } catch (error) {
    const cancelled = abort.signal.aborted, certain = !sent || error instanceof ProviderRefused;
    const status = cancelled ? "cancelled" : certain ? "failed" : job.costState === "none" && !(error instanceof Invalid) ? "failed" : "unknown";
    run(`UPDATE jobs SET status=?, error=?, errorCode=?, endedAt=?, costState=CASE WHEN costState='reserved' THEN ? ELSE costState END WHERE id=?`,
      status, cancelled ? "You stopped this." : error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
      error instanceof ProviderRefused ? error.code : cancelled ? "cancelled" : "lost", Date.now(), certain && !cancelled ? "released" : "unconfirmed", id);
  } finally { aborts().delete(id); }
}

export function cancelJob(id: string) {
  // Not started yet: nothing was sent, so the hold can be let go.
  const queued = run(`UPDATE jobs SET status='cancelled', error='You stopped this before it started.', errorCode='cancelled', endedAt=?,
    costState=CASE costState WHEN 'reserved' THEN 'released' ELSE costState END WHERE id=? AND status='queued'`, Date.now(), id).changes;
  if (!queued) aborts().get(id)?.abort();
}
export const listJobs = (projectId?: string) => (projectId
  ? all<Row>("SELECT * FROM jobs WHERE projectId=? ORDER BY createdAt DESC LIMIT 200", projectId)
  : all<Row>("SELECT * FROM jobs ORDER BY createdAt DESC LIMIT 300")).map(toJob);
