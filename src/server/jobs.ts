import { randomUUID } from "node:crypto";
import { checkBudget } from "../domain/budget.ts";
import { findPanel, Invalid, type Strip } from "../domain/strip.ts";
import type { DrawRequest, Job } from "../domain/types.ts";
import { all, one, run, transaction } from "./db.ts";
import { imageProvider } from "./providers/index.ts";
import { ProviderRefused, type DrawInput } from "./providers/types.ts";
import { readAsset, saveAsset } from "./assets.ts";
import { engine } from "./engine/index.ts";
import { card, project } from "./store.ts";
import { caps, isCost, liveEnabled, overran, Refused, spending } from "./spend.ts";

type Row = Omit<Job, "request"> & { request: string; idempotencyKey: string };
export const toJob = ({ idempotencyKey: _key, ...row }: Row): Job => { void _key; return { ...row, request: JSON.parse(row.request) }; };

export type NewJob = { projectId: string; chapterId: string; panelId: string; key: string; confirmed: boolean; request: DrawRequest };

function drawingInputs(projectId: string, request: DrawRequest, requireSharing: boolean, nonce = "", at = { chapterId: "", panelId: "" }): DrawInput {
  const picture = (assetId: string) => {
    const asset = one<{ mime: string; mayShare: number }>("SELECT mime,mayShare FROM assets WHERE id=? AND projectId=?", assetId, projectId);
    if (!asset) throw new Refused("missing", "A picture this request needs was deleted.");
    if (requireSharing && !asset.mayShare) throw new Refused("private", "One of these pictures is private. Allow it to be sent before using it.");
    return asset;
  };
  const source = (assetId: string) => ({
    id: assetId, mime: picture(assetId).mime,
    async bytes() {
      const { bytes } = await readAsset(assetId, projectId);
      picture(assetId);
      return bytes;
    },
  });
  const parent = request.parentTakeId
    ? one<{ assetId: string | null; recipe: string | null }>("SELECT assetId,recipe FROM takes WHERE id=? AND projectId=?", request.parentTakeId, projectId)
    : null;
  if (requireSharing && request.parentTakeId && !parent?.assetId) throw new Refused("missing", "The take no longer has a picture to send.");
  // Only canon ever leaves this computer. The practice artist runs here, so it may use ideas too.
  const facts = [...new Set([...request.cardIds, ...(request.sheet ? [request.sheet.cardId] : [])])].flatMap(cardId => {
    const row = one<{ status: string }>("SELECT status FROM cards WHERE id=? AND projectId=? AND deletedAt IS NULL", cardId, projectId);
    if (!row || (requireSharing && row.status !== "canon")) return [];
    const c = card(projectId, cardId); return [{ id: c.id, kind: c.kind, title: c.title, body: c.body, values: c.profile.values }];
  });
  return { ...request, references: request.referenceIds.map(source), parent: parent?.assetId ? { ...source(parent.assetId), recipe: parent.recipe } : null, facts, look: project(projectId).look, nonce, ...around(at, requireSharing) };
}

export function createJob(input: NewJob): Job {
  const provider = imageProvider(), { info } = provider;
  if (!info.methods.includes(input.request.method)) throw new Refused("unsupported", `${info.name} can’t do that kind of drawing.`);
  if (input.request.count > info.maxCount) throw new Refused("unsupported", `${info.name} makes up to ${info.maxCount} takes at a time.`);
  const job = transaction(() => {
    const same = one<Row>("SELECT * FROM jobs WHERE idempotencyKey=?", input.key);
    if (same) return { row: same, fresh: false, approvedFacts: null };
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
    const approvedFacts = info.placeholder ? null : JSON.stringify(drawingInputs(input.projectId, input.request, true).facts);
    const id = randomUUID();
    run(`INSERT INTO jobs(id,projectId,chapterId,panelId,idempotencyKey,provider,model,status,request,costState,reserved,createdAt)
      VALUES(?,?,?,?,?,?,?,'queued',?,?,?,?)`, id, input.projectId, input.chapterId, input.panelId, input.key, info.id, info.model,
      JSON.stringify(input.request), info.paid ? "reserved" : "none", ceiling ?? 0, Date.now());
    return { row: one<Row>("SELECT * FROM jobs WHERE id=?", id)!, fresh: true, approvedFacts };
  });
  if (job.fresh) enqueue(job.row.id, job.approvedFacts);
  return toJob(job.row);
}

// One request at a time. Never parallel, never retried.
const state = globalThis as typeof globalThis & { __drawQueue?: Promise<void>; __drawAbort?: Map<string, AbortController> };
const aborts = () => state.__drawAbort ??= new Map();
function enqueue(id: string, approvedFacts: string | null) {
  state.__drawQueue = (state.__drawQueue ?? Promise.resolve()).then(() => perform(id, approvedFacts)).catch(error => console.error("Draw queue:", (error as Error).message));
}
export const queueIdle = () => state.__drawQueue ?? Promise.resolve();

async function perform(id: string, approvedFacts: string | null) {
  if (!run("UPDATE jobs SET status='running', startedAt=? WHERE id=? AND status='queued'", Date.now(), id).changes) return;
  const job = toJob(one<Row>("SELECT * FROM jobs WHERE id=?", id)!);
  const { projectId, request } = job;
  const abort = new AbortController();
  aborts().set(id, abort);
  let sent = false;
  try {
    const provider = imageProvider();
    const { info } = provider;
    if (info.id !== job.provider || info.model !== job.model || info.paid !== (job.costState === "reserved") || info.placeholder !== (approvedFacts === null)) {
      throw new Refused("changed", "The image service changed before this started. Review the drawing and try again.");
    }
    if (info.paid) {
      if (overran()) throw new Refused("over-estimate", "An earlier request cost more than its estimate. Review it on the usage page first.");
      const ceiling = provider.ceiling(request);
      // The current reservation already counts in every period total.
      const { daily, monthly, trial } = spending(), held = job.reserved;
      const refusal = checkBudget(ceiling, true, liveEnabled(), caps(), { daily: daily - held, monthly: monthly - held, trial: trial - held });
      if (refusal) throw new Refused(refusal.code, refusal.message);
      if (ceiling !== null && ceiling > held) throw new Refused("changed", "The cost estimate increased. Review the drawing and try again.");
    }
    const input = drawingInputs(projectId, request, !info.placeholder, id, job);
    if (approvedFacts !== null && approvedFacts !== JSON.stringify(input.facts)) {
      throw new Refused("changed", "The selected canon changed. Review the drawing and try again.");
    }
    sent = true;
    const result = await provider.draw(input, abort.signal);
    // Record the money first. A problem saving pictures must not hide a charge.
    if (provider.info.paid) {
      const cost = isCost(result.cost) ? result.cost : null;
      const over = cost !== null && cost > job.reserved;
      run("UPDATE jobs SET settled=?, costState=?, errorCode=?, model=? WHERE id=?", cost,
        cost === null ? "unconfirmed" : "settled", over ? "over-estimate" : null, result.model ?? job.model, id);
    }
    const saved: { assetId: string | null; tone: number; recipe: string | null; review: string | null }[] = [], source = info.simulated ? "simulated" : "generated", { words } = input;
    for (const drawn of result.drawn) {
      // The critic only advises. If it can't answer, the picture still arrives.
      const review = drawn.image ? await engine().critic.review({ request, direction: request.direction, recipe: drawn.recipe ?? null, words }).catch(() => null) : null;
      saved.push({ tone: drawn.tone, recipe: drawn.recipe ?? null, review: review && JSON.stringify(review), assetId: drawn.image ? (await saveAsset(projectId, drawn.image, `Take ${saved.length + 1}`, source)).id : null });
    }
    transaction(() => {
      for (const take of saved) run(`INSERT INTO takes(id,projectId,panelId,jobId,assetId,tone,source,rough,status,createdAt,recipe,review,direction,note) VALUES(?,?,?,?,?,?,?,?,'new',?,?,?,?,?)`,
        randomUUID(), projectId, job.panelId, id, take.assetId, take.tone, take.assetId ? source : "placeholder", request.method === "rough" ? 1 : 0, Date.now(), take.recipe, take.review, request.direction && JSON.stringify(request.direction), request.note);
      run("UPDATE jobs SET status='succeeded', endedAt=? WHERE id=?", Date.now(), id);
    });
  } catch (error) {
    const cancelled = abort.signal.aborted, certain = !sent || error instanceof ProviderRefused;
    const status = cancelled ? "cancelled" : certain ? "failed" : job.costState === "none" && !(error instanceof Invalid) ? "failed" : "unknown";
    run(`UPDATE jobs SET status=?, error=?, errorCode=?, endedAt=?, costState=CASE WHEN costState='reserved' THEN ? ELSE costState END WHERE id=?`,
      status, cancelled ? "You stopped this." : error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
      error instanceof ProviderRefused || error instanceof Refused ? error.code : cancelled ? "cancelled" : "lost", Date.now(), certain && !cancelled ? "released" : "unconfirmed", id);
  } finally { aborts().delete(id); }
}

/** The rest of the scene around one picture. */
function around({ chapterId, panelId }: { chapterId: string; panelId: string }, sharing: boolean) {
  const row = one<{ doc: string }>("SELECT doc FROM chapters WHERE id=?", chapterId), f = row && findPanel(JSON.parse(row.doc) as Strip, panelId);
  return { earlier: f && !sharing ? f.sequence.panels.slice(0, f.index).reverse().map(p => p.brief) : [], words: f ? f.sequence.letters.filter(l => l.panelId === panelId && l.text.trim()).length : 0 };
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
