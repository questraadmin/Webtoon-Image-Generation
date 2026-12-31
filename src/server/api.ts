import { randomUUID } from "node:crypto";
import { copyFile } from "node:fs/promises";
import { join } from "node:path";
import type { SQLInputValue } from "node:sqlite";
import { guessProfile, isCast, parseProfile } from "../domain/cast.ts";
import { shortTitle } from "../domain/plan.ts";
import { emptyStrip, layoutStrip, Invalid, parseStrip, stripAssetIds, type Strip } from "../domain/strip.ts";
import { CARD_KINDS, REF_ROLES, VIEWS, type Card, type Choice, type Cover, type ContextItem, type Link, type Message, type MessageMeta, type Project,
  type Proposal, type Reference, type Snapshot } from "../domain/types.ts";
import { artRoutes, drawRequest, lookPicture, sketchPicture } from "./art.ts";
import { deleteFiles, listAssets, readAsset, saveAsset } from "./assets.ts";
import { all, one, run, runtime, transaction } from "./db.ts";
import { engineParts } from "./engine/index.ts";
import { MAX_BYTES } from "./images.ts";
import { found, HttpError, ids, oneOf, text, title, type Body, type Call, type Route } from "./input.ts";
import { cancelJob, createJob, listJobs } from "./jobs.ts";
import { beginCall, callEstimate, listCalls, stopCall, stopCalls } from "./calls.ts";
import { addCases, cancelBatch, estimate, overview, rate, reveal, startRuns } from "./compare.ts";
import { instructions } from "./instructions.ts";
import { libraryPicture, libraryRoutes, savePicture } from "./library.ts";
import { localPartner, localPartners } from "./partners.ts";
import { publishingRoutes } from "./publishing.ts";
import { caps, liveEnabled, Refused, settle, spending } from "./spend.ts";
import { defaultPartner, textProvider, textProviders } from "./text/index.ts";
import { ProviderRefused } from "./providers/types.ts";
import { buildContext, buildTurns, readReply, taskFor } from "../domain/text.ts";
import { imageProvider, nextOutcome, OUTCOMES, rehearse } from "./providers/index.ts";
import { card, CARD, cards, chapter, CHAPTER, chapters, links, now, project, readLook, readSeries, REF, refs, releases, TAKE, touch, toProject, toTake, type ChapterRow, type ProjectRow, type TakeRow } from "./store.ts";

const nextSort = (table: "cards" | "chapters", p: string) =>
  one<{ n: number }>(`SELECT COALESCE(MAX(sort),0)+1 n FROM ${table} WHERE projectId=?`, p)!.n;

const saveCardVersion = (c: Card) =>
  run("INSERT OR IGNORE INTO card_versions VALUES(?,?,?,?,?,?)", c.id, c.rev, c.title, c.body, c.status, c.updatedAt);

function addCard(p: string, body: Body) {
  const c: Card = { id: randomUUID(), projectId: p, kind: oneOf(body.kind, CARD_KINDS), title: text(body.title ?? "", 200, "The title").trim(),
    body: text(body.body ?? "", 40000), status: oneOf(body.status ?? "idea", ["idea", "canon"]), sort: nextSort("cards", p), rev: 1,
    needsReview: false, source: oneOf(body.source ?? "you", ["you", "partner"]), updatedAt: now(), secret: body.secret === true, profile: { values: {}, locked: [] } };
  // A new character always starts out looking like someone. The creator changes what isn’t right.
  if (isCast(c.kind)) c.profile = body.profile ? parseProfile(c.kind, body.profile) : { values: guessProfile(c.kind, c.title, c.body), locked: [] };
  if (!c.title && !c.body) throw new Invalid("Write something first.");
  transaction(() => {
    run(`INSERT INTO cards(${CARD}) VALUES(?,?,?,?,?,?,?,?,0,?,?,?,?)`, c.id, p, c.kind, c.title || "Untitled", c.body, c.status, c.sort, 1, c.source, c.updatedAt, c.secret ? 1 : 0, JSON.stringify(c.profile));
    saveCardVersion({ ...c, title: c.title || "Untitled" }); touch(p);
  });
  return card(p, c.id);
}
/** When settled facts change, point out the scenes that rely on them. Never rewrite them. */
function flagDependents(p: string, before: Card, after: { title: string; body: string; status: string }) {
  if (before.status !== "canon" || (before.title === after.title && before.body === after.body && after.status === "canon")) return;
  run(`UPDATE cards SET needsReview=1 WHERE projectId=? AND kind='scene' AND id<>? AND id IN
    (SELECT fromId FROM links WHERE toId=? UNION SELECT toId FROM links WHERE fromId=?)`, p, before.id, before.id, before.id);
}
function editCard({ p, id, body }: Call) {
  return transaction(() => {
    const old = card(p, id);
    if (body.rev !== undefined && body.rev !== old.rev) throw new HttpError(409, "This changed in another window. Reopen it to see the latest text.");
    const next = { ...old, title: body.title === undefined ? old.title : title(body.title), body: body.body === undefined ? old.body : text(body.body, 40000),
      kind: body.kind === undefined ? old.kind : oneOf(body.kind, CARD_KINDS), status: body.status === undefined ? old.status : oneOf(body.status, ["idea", "canon"]),
      sort: typeof body.sort === "number" && Number.isFinite(body.sort) ? body.sort : old.sort,
      needsReview: body.needsReview === false ? false : old.needsReview, secret: typeof body.secret === "boolean" ? body.secret : old.secret };
    next.profile = parseProfile(next.kind, body.profile ?? old.profile);
    const content = next.title !== old.title || next.body !== old.body || next.status !== old.status || next.kind !== old.kind;
    if (content) flagDependents(p, old, next);
    const rev = content ? old.rev + 1 : old.rev, at = content ? now() : old.updatedAt;
    run("UPDATE cards SET kind=?,title=?,body=?,status=?,sort=?,needsReview=?,secret=?,profile=?,rev=?,updatedAt=? WHERE id=?", next.kind, next.title, next.body, next.status,
      next.sort, next.needsReview ? 1 : 0, next.secret ? 1 : 0, JSON.stringify(next.profile), rev, at, id);
    if (content) saveCardVersion({ ...next, rev, updatedAt: at });
    touch(p);
    return card(p, id);
  });
}

function checkedStrip(p: string, value: unknown): Strip {
  const doc = parseStrip(value);
  for (const id of new Set(stripAssetIds(doc))) {
    if (!one("SELECT 1 FROM assets WHERE id=? AND projectId=?", id, p)) throw new Invalid("A picture on this strip isn’t part of the project.");
  }
  return doc;
}
function addChapter(p: string, name: string, doc: Strip = emptyStrip()) {
  const id = randomUUID();
  run(`INSERT INTO chapters(${CHAPTER},doc) VALUES(?,?,?,?,1,?,?)`, id, p, name, nextSort("chapters", p), now(), JSON.stringify(doc));
  touch(p);
  return id;
}
function keepVersion(c: ChapterRow, label: string, auto: boolean) {
  run("INSERT INTO chapter_versions VALUES(?,?,?,?,?,?)", randomUUID(), c.id, label, auto ? 1 : 0, now(), c.doc);
  // Named versions are kept forever. Automatic ones are a rolling safety net.
  run(`DELETE FROM chapter_versions WHERE chapterId=? AND auto=1 AND id NOT IN
    (SELECT id FROM chapter_versions WHERE chapterId=? AND auto=1 ORDER BY at DESC LIMIT 40)`, c.id, c.id);
}
const AUTO_EVERY = 5 * 60_000;

function saveChapter({ p, id, body }: Call) {
  const doc = checkedStrip(p, body.doc);
  return transaction(() => {
    const old = chapter(p, id);
    if (body.rev !== old.rev) throw new HttpError(409, "This chapter changed in another window.");
    const last = one<{ at: number }>("SELECT MAX(at) at FROM chapter_versions WHERE chapterId=?", id)?.at ?? 0;
    if (now() - last > AUTO_EVERY && old.rev > 1) keepVersion(old, "Autosave", true);
    run("UPDATE chapters SET doc=?, rev=rev+1, updatedAt=? WHERE id=?", JSON.stringify(doc), now(), id);
    touch(p);
    return { rev: old.rev + 1 };
  });
}

type MessageRow = Omit<Message, "context" | "proposals" | "meta"> & { context: string; proposals: string; meta: string };
const toMessage = (m: MessageRow): Message => ({ id: m.id, role: m.role, text: m.text, at: m.at, context: JSON.parse(m.context), proposals: JSON.parse(m.proposals), meta: JSON.parse(m.meta) });
const messages = (p: string) => all<MessageRow>("SELECT * FROM (SELECT * FROM messages WHERE projectId=? ORDER BY at DESC, rowid DESC LIMIT 200) ORDER BY at", p).map(toMessage);
function addMessage(p: string, role: Message["role"], value: string, context: ContextItem[], proposals: Proposal[], at = now(), meta: MessageMeta = {}) {
  const m = { id: randomUUID(), role, text: value, context, proposals, at, meta };
  run("INSERT INTO messages (id,projectId,role,text,context,proposals,at,meta) VALUES(?,?,?,?,?,?,?,?)", m.id, p, role, value, JSON.stringify(context), JSON.stringify(proposals), at, JSON.stringify(meta));
  return m;
}
function readContext(raw: unknown): ContextItem[] {
  if (!Array.isArray(raw) || raw.length > 30) throw new Invalid("Bad context.");
  return raw.map((c: Body): ContextItem => ({ type: oneOf(c.type, ["card", "chapter", "sequence", "panel", "region", "letter", "reference"]),
    id: text(c.id, 100), label: text(c.label, 300), ...(c.detail ? { detail: text(c.detail, 4000) } : {}) }));
}
/** Exactly what a message would send. The preview and the real thing use this same code. */
function compose(p: string, message: string, selection: ContextItem[], again = false) {
  // When trying again, the message is already in the conversation. Don't say it twice.
  let history = messages(p);
  if (again) history = history.slice(0, Math.max(0, history.findLastIndex(m => m.role === "you")));
  const strip = project(p).chapterId ? one<{ doc: string }>("SELECT doc FROM chapters WHERE id=?", project(p).chapterId) : undefined, picked = new Set(selection.map(s => s.id));
  // Working on a picture means its written scene matters, even if that card isn't selected.
  const sceneIds = strip && picked.size ? (JSON.parse(strip.doc) as Strip).sequences.filter(q => q.sceneId && (picked.has(q.id) || q.panels.some(x => picked.has(x.id)) || q.letters.some(l => picked.has(l.id)))).map(q => q.sceneId!) : [];
  const context = buildContext({ message, cards: cards(p), links: links(p), selection, history, sceneIds }), guide = instructions(process.env.PARTNER_INSTRUCTIONS || "starter", taskFor(message, selection));
  return { context, guide, turns: buildTurns(guide.text, context, message) };
}
const choice = (p: string) => { const { partnerId } = project(p); return localPartner(partnerId) ? null : textProvider(partnerId); };
const MAX_MESSAGE = 20000;
/** A new scene is connected to everyone it names, so their looks and canon follow it into every drawing. */
function linkScene(p: string, scene: Card) {
  if (scene.kind !== "scene") return;
  for (const c of cards(p)) if (c.id !== scene.id && isCast(c.kind) && c.title.split(/\s+/).some(w => w.length > 2 && !/^(the|and|old|mr|mrs)$/i.test(w) && scene.body.includes(w))) run("INSERT OR IGNORE INTO links VALUES(?,?,?,?,?)", randomUUID(), p, scene.id, c.id, "appears in");
}
function markPicked(p: string, pick: Choice) {
  const m = messages(p).findLast(x => x.meta?.choices?.some(c => c.id === pick.id));
  if (m) run("UPDATE messages SET meta=? WHERE id=?", JSON.stringify({ ...m.meta, picked: pick.id }), m.id);
}
async function talk(p: string, value: unknown, rawContext: unknown, how: { key?: unknown; offline?: boolean; again?: boolean; pick?: unknown } = {}) {
  const message = text(value, MAX_MESSAGE, "The message").trim(), context = readContext(rawContext);
  if (!message) throw new Invalid("Write a message before sending.");
  const service = how.offline ? null : choice(p);
  if (!service) {
    const partner = localPartner(how.offline ? "offline" : project(p).partnerId) ?? localPartner("offline")!, last = messages(p).findLast(m => m.role === "partner");
    const pick = how.pick ? found(messages(p).flatMap(m => m.meta?.choices ?? []).find(c => c.id === how.pick)) : null;
    if (!how.again) addMessage(p, "you", message, context, []);
    const x = project(p), sceneIds = new Set(cards(p).filter(c => c.kind === "scene").map(c => c.id)), laidOut = chapters(p).some(c => (JSON.parse(chapter(p, c.id).doc) as Strip).sequences.some(q => q.sceneId && sceneIds.has(q.sceneId)));
    const reply = await partner.reply({ message, cards: cards(p), context, story: { look: x.look, laidOut }, pick, asked: last?.meta?.ask });
    return transaction(() => {
      // The creator chose or wrote these, so they go on the board at once, as ideas.
      const added = (reply.add ?? []).map((a): Proposal => { const made = addCard(p, { ...a, source: pick ? "partner" : "you", ...(a.values ? { profile: { values: a.values, locked: [] } } : {}) }); linkScene(p, made);
        return { id: randomUUID(), state: "accepted", type: "card", kind: made.kind, title: made.title, body: made.body, cardId: made.id }; });
      if (reply.look) run("UPDATE projects SET look=? WHERE id=?", JSON.stringify(readLook({ id: reply.look }, x.look)), p);
      if (pick) markPicked(p, pick);
      touch(p);
      return [addMessage(p, "partner", reply.text, [], [...added, ...reply.proposals], now() + 1, { via: { name: partner.info.name, cost: 0, ms: 0 }, ...(reply.choices ? { choices: reply.choices } : {}), ...(reply.ask ? { ask: reply.ask } : {}) })];
    });
  }
  const { context: story, guide, turns } = compose(p, message, context, how.again), { info } = service;
  // Permission is read again here, so taking it back stops the very next message.
  const call = beginCall({ purpose: "chat", projectId: p, provider: service, turns, key: text(how.key ?? randomUUID(), 100), confirmed: !info.paid || project(p).allowed.includes(info.id),
    trace: { cards: story.cards.map(c => ({ id: c.id, rev: c.rev })), instructions: guide.hash, task: guide.task } });
  if (!how.again) addMessage(p, "you", message, context, []);
  touch(p);
  const result = await call.send();
  // The project may have been deleted while the answer was on its way.
  if (!one("SELECT 1 FROM projects WHERE id=?", p)) return [];
  if (!result.ok) return [addMessage(p, "partner", result.message, [], [], now() + 1, { problem: { code: result.code, held: result.held } })];
  const reply = readReply(result.text, story.cards), notes = [...reply.problems, ...(result.cutShort ? ["The answer hit its length limit."] : [])], via = { name: info.name, cost: result.cost, ms: result.ms };
  return [reply.text || reply.proposals.length ? addMessage(p, "partner", reply.text || "Here’s a suggestion.", [], reply.proposals, now() + 1, { via, ...(notes.length ? { notes } : {}) })
    : addMessage(p, "partner", `${info.name} answered in a form the app couldn’t read.`, [], [], now() + 1, { via, problem: { code: "unreadable", held: false } })];
}

export type RefRow = Reference & { projectId: string };

function snapshot(p: string): Snapshot {
  return { project: project(p), cards: cards(p), links: links(p), assets: listAssets(p),
    references: refs(p), chapters: chapters(p), messages: messages(p), provider: imageProvider().info, partner: choice(p) ? { id: choice(p)!.info.id, name: choice(p)!.info.name, offline: false } : (localPartner(project(p).partnerId) ?? localPartner("offline")!).info,
    partners: [...localPartners.map(x => ({ ...x.info, company: "", model: "rules", paid: false, terms: "", blocked: null })), ...textProviders().map(t => ({ ...t.info, offline: false, blocked: t.blocked() ?? (t.info.paid && !liveEnabled() ? "Paid AI is switched off" : null) }))],
    answering: !!one("SELECT 1 FROM ai_calls WHERE projectId=? AND purpose='chat' AND status='running'", p), releases: releases(p), engine: engineParts() };
}
async function duplicate(p: string) {
  const source = project(p), table = (name: string) => all<Record<string, SQLInputValue>>(`SELECT * FROM ${name} WHERE projectId=?`, p);
  const names = ["assets", "cards", "links", "refs", "chapters", "messages", "takes", "releases"];
  const rows = Object.fromEntries(names.map(name => [name, table(name)]));
  const map = new Map<string, string>([[p, randomUUID()]]);
  const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
  // Every id is a random UUID, so one pass re-links rows and saved documents alike.
  const swap = (v: SQLInputValue) => typeof v !== "string" ? v : v.replace(uuid, old => map.get(old) ?? (map.set(old, randomUUID()), map.get(old)!));
  const copies = rows.assets.map(a => [String(a.id), String(swap(a.id))]);
  await Promise.all(copies.map(([from, to]) => copyFile(join(runtime().assets, from), join(runtime().assets, to))));
  try {
    transaction(() => {
      // Permission to share isn't copied. The copy starts private.
      run("INSERT INTO projects(id,title,status,createdAt,updatedAt,view,chapterId,partnerId,series,look) VALUES(?,?,'active',?,?,?,?,?,?,?)", map.get(p)!, `${source.title} (copy)`.slice(0, 200), now(), now(), source.view, source.chapterId ? swap(source.chapterId) : null, localPartner(source.partnerId) ? source.partnerId : defaultPartner(), swap(JSON.stringify(source.series)), JSON.stringify(source.look));
      for (const name of names) for (const row of rows[name]) {
        const keys = Object.keys(row);
        run(`INSERT INTO ${name}(${keys}) VALUES(${keys.map(() => "?")})`, ...keys.map(k => k === "sha256" ? row[k] : swap(row[k])));
      }
      for (const v of all<Record<string, SQLInputValue>>("SELECT v.* FROM card_versions v JOIN cards c ON c.id=v.cardId WHERE c.projectId=?", p)) {
        run("INSERT INTO card_versions VALUES(?,?,?,?,?,?)", swap(v.cardId), v.rev, v.title, v.body, v.status, v.at);
      }
      for (const v of all<Record<string, SQLInputValue>>("SELECT v.* FROM chapter_versions v JOIN chapters c ON c.id=v.chapterId WHERE c.projectId=?", p)) {
        run("INSERT INTO chapter_versions VALUES(?,?,?,?,?,?)", swap(v.id), swap(v.chapterId), v.label, v.auto, v.at, swap(v.doc));
      }
    });
  } catch (error) { await deleteFiles(copies.map(c => c[1])); throw error; }
  return { id: map.get(p) };
}

/** The top of the chapter in miniature, or the story's own words while there are no pictures. */
function cover(p: Project): Cover {
  const row = p.chapterId ? one<{ doc: string }>("SELECT doc FROM chapters WHERE id=? AND deletedAt IS NULL", p.chapterId) : undefined;
  const strip = row ? JSON.parse(row.doc) as Strip : emptyStrip(), layout = layoutStrip(strip), height = 1300;
  const near = strip.sequences.filter(q => layout.sequences[q.id].y < height);
  const line = one<{ t: string }>("SELECT body t FROM cards WHERE projectId=? AND kind='premise' AND deletedAt IS NULL AND body<>'' ORDER BY status, sort LIMIT 1", p.id)
    ?? one<{ t: string }>("SELECT text t FROM messages WHERE projectId=? AND role='you' ORDER BY at LIMIT 1", p.id);
  return { line: line?.t.slice(0, 220) ?? "", bands: near.map(q => ({ y: layout.sequences[q.id].y, h: layout.sequences[q.id].h, color: q.background })),
    panels: near.flatMap(q => q.panels.map(x => { const at = layout.sequences[q.id], b = at.panels[x.id]; return { x: b.x, y: at.y + b.y, w: b.w, h: b.h, tone: x.tone, assetId: x.assetId }; })).filter(b => b.y < height) };
}

const batchOf = (b: Body) => ({ caseId: text(b.caseId, 64), providerIds: ids(b.providerIds, 8), set: text(b.set ?? "starter", 100), repeats: Number(b.repeats ?? 1) });
const P = "/projects/:p";
const routes: Route[] = [
  ...libraryRoutes, ...artRoutes, ...publishingRoutes,
  ["GET", "/home", () => ({ provider: imageProvider().info, projects: all<ProjectRow>(`SELECT p.*,
      (SELECT COUNT(*) FROM chapters c WHERE c.projectId=p.id AND c.deletedAt IS NULL) chapterCount,
      (SELECT title FROM chapters c WHERE c.id=p.chapterId) chapterTitle FROM projects p ORDER BY updatedAt DESC`).map(toProject).map(x => ({ ...x, cover: cover(x) })) })],
  ["POST", "/projects", async ({ body }) => {
    const idea = text(body.idea ?? "", 20000, "The idea").trim(), id = randomUUID();
    const name = text(body.title ?? "", 200).trim() || shortTitle(idea, 8) || "Untitled story";
    transaction(() => {
      run("INSERT INTO projects(id,title,createdAt,updatedAt,partnerId) VALUES(?,?,?,?,?)", id, name, now(), now(), defaultPartner());
      run("UPDATE projects SET chapterId=? WHERE id=?", addChapter(id, "Chapter 1"), id);
    });
    // A real model can take a minute. Open the project at once and let the reply arrive there.
    if (idea) { const reply = talk(id, idea, []); if (localPartner(defaultPartner())) await reply; else reply.catch(e => console.error("Partner:", (e as Error).message)); }
    return { id };
  }],
  ["GET", P, ({ p }) => snapshot(p)],
  ["PATCH", P, ({ p, body }) => {
    const old = project(p);
    if (body.chapterId !== undefined) chapter(p, text(body.chapterId, 64));
    if (body.partnerId !== undefined) {
      const id = text(body.partnerId, 64), service = localPartner(id) ? null : textProvider(id);
      if (!localPartner(id) && !service) throw new Invalid("That partner isn’t available.");
      const allowed = new Set(old.allowed);
      if (body.allow === false) allowed.delete(text(body.revoke ?? id, 64));
      if (service && body.allow === true) allowed.add(id);
      if (service?.info.paid && !allowed.has(id)) throw new Refused("consent", `Allow ${service.info.company} to read this project first.`);
      run("UPDATE projects SET partnerId=?,allowed=? WHERE id=?", id, JSON.stringify([...allowed]), p);
      if (body.allow === false) stopCalls(p);
      return project(p);
    }
    const next = { title: body.title === undefined ? old.title : title(body.title), status: body.status === undefined ? old.status : oneOf(body.status, ["active", "archived", "trashed"]),
      view: body.view === undefined ? old.view : oneOf(body.view, VIEWS), chapterId: (body.chapterId as string | undefined) ?? old.chapterId, series: body.series === undefined ? old.series : readSeries(p, body.series, old.series), look: body.look === undefined ? old.look : readLook(body.look, old.look) };
    // Looking around is not an edit, so it leaves the "last edited" time alone.
    run("UPDATE projects SET title=?,status=?,view=?,chapterId=?,series=?,look=?,updatedAt=? WHERE id=?", next.title, next.status, next.view, next.chapterId, JSON.stringify(next.series), JSON.stringify(next.look), [body.title, body.series, body.look].every(v => v === undefined) ? old.updatedAt : now(), p);
    return project(p);
  }],
  ["DELETE", P, async ({ p, body }) => {
    const old = project(p);
    if (old.status !== "trashed") throw new Invalid("Move the project to Trash first.");
    if (body.confirm !== old.title) throw new Invalid("Type the project’s title to delete it.");
    if (one("SELECT 1 FROM jobs WHERE projectId=? AND status IN ('queued','running')", p)) throw new Refused("busy", "A picture is still being drawn. Wait for it or stop it first.");
    const files = listAssets(p).map(a => a.id);
    run("DELETE FROM projects WHERE id=?", p);
    await deleteFiles(files);
    return {};
  }],
  ["POST", `${P}/duplicate`, ({ p }) => duplicate(p)],

  ["POST", `${P}/cards`, ({ p, body }) => addCard(p, body)],
  ["PATCH", `${P}/cards/:id`, editCard],
  ["DELETE", `${P}/cards/:id`, ({ p, id }) => transaction(() => {
    flagDependents(p, card(p, id), { title: "", body: "", status: "deleted" });
    run("UPDATE cards SET deletedAt=? WHERE id=?", now(), id); touch(p); return {};
  })],
  ["POST", `${P}/cards/:id/undelete`, ({ p, id }) => { card(p, id); run("UPDATE cards SET deletedAt=NULL WHERE id=?", id); return card(p, id); }],
  ["GET", `${P}/cards/:id/versions`, ({ p, id }) => { card(p, id); return all("SELECT rev,title,body,status,at FROM card_versions WHERE cardId=? ORDER BY rev DESC", id); }],
  ["POST", `${P}/links`, ({ p, body }) => {
    const from = card(p, text(body.fromId, 64)), to = card(p, text(body.toId, 64));
    if (from.id === to.id) throw new Invalid("Choose a different card.");
    run("INSERT INTO links VALUES(?,?,?,?,?) ON CONFLICT(fromId,toId) DO UPDATE SET label=excluded.label", randomUUID(), p, from.id, to.id, text(body.label ?? "", 100).trim());
    touch(p);
    return found(one<Link>("SELECT id,fromId,toId,label FROM links WHERE fromId=? AND toId=?", from.id, to.id));
  }],
  ["DELETE", `${P}/links/:id`, ({ p, id }) => { run("DELETE FROM links WHERE id=? AND projectId=?", id, p); return {}; }],

  ["PATCH", `${P}/assets/:id`, ({ p, id, body }) => {
    if (typeof body.mayShare !== "boolean") throw new Invalid("Choose private or allowed.");
    found(one("SELECT 1 FROM assets WHERE id=? AND projectId=?", id, p));
    run("UPDATE assets SET mayShare=? WHERE id=?", body.mayShare ? 1 : 0, id);
    return found(listAssets(p).find(a => a.id === id));
  }],
  ["POST", `${P}/refs`, ({ p, body }) => transaction(() => {
    const assetId = text(body.assetId, 64), cardId = body.cardId == null ? null : card(p, text(body.cardId, 64)).id, id = randomUUID();
    found(one("SELECT 1 FROM assets WHERE id=? AND projectId=?", assetId, p));
    const old = body.replacesId ? found(one<RefRow>("SELECT * FROM refs WHERE id=? AND projectId=?", text(body.replacesId, 64), p)) : null;
    // The old picture stays on file, so a replacement can always be undone.
    if (old) run("UPDATE refs SET status='replaced' WHERE id=?", old.id);
    run(`INSERT INTO refs(${REF},projectId) VALUES(?,?,?,?,?,'idea',?,?,?,?,?)`, id, old ? old.cardId : cardId, assetId, old ? old.role : oneOf(body.role ?? "other", REF_ROLES),
      old ? old.label : text(body.label ?? "", 200), old?.id ?? null, now(), old?.slot ?? "", old?.note ?? text(body.note ?? "", 500), p);
    touch(p);
    return refs(p);
  })],
  ["PATCH", `${P}/refs/:id`, ({ p, id, body }) => transaction(() => {
    const old = found(one<RefRow>("SELECT * FROM refs WHERE id=? AND projectId=?", id, p));
    const status = body.status === undefined ? old.status : oneOf(body.status, ["idea", "approved", "replaced"]);
    if (body.restore === true) {
      // Bring back an earlier picture: whichever one took its place steps aside.
      const family = new Set([id]), list = refs(p);
      for (let grew = true; grew;) { grew = false; for (const r of list) if (!family.has(r.id) && (r.replacesId && family.has(r.replacesId) || list.some(o => family.has(o.id) && o.replacesId === r.id))) { family.add(r.id); grew = true; } }
      for (const other of family) run("UPDATE refs SET status='replaced' WHERE id=?", other);
    }
    run("UPDATE refs SET status=?,role=?,label=?,note=?,cardId=? WHERE id=?", body.restore === true ? "idea" : status, body.role === undefined ? old.role : oneOf(body.role, REF_ROLES),
      body.label === undefined ? old.label : text(body.label, 200), body.note === undefined ? old.note : text(body.note, 500), body.cardId === undefined ? old.cardId : body.cardId === null ? null : card(p, text(body.cardId, 64)).id, id);
    touch(p);
    return refs(p);
  })],
  ["DELETE", `${P}/refs/:id`, ({ p, id }) => { run("DELETE FROM refs WHERE id=? AND projectId=?", id, p); return refs(p); }],

  ["POST", `${P}/chapters`, ({ p, body }) => { project(p); addChapter(p, title(body.title)); return chapters(p); }],
  ["GET", `${P}/chapters/:id`, ({ p, id }) => { const c = chapter(p, id); return { ...c, doc: JSON.parse(c.doc) }; }],
  ["PUT", `${P}/chapters/:id`, saveChapter],
  ["PATCH", `${P}/chapters/:id`, ({ p, id, body }) => {
    const old = chapter(p, id);
    run("UPDATE chapters SET title=?,sort=? WHERE id=?", body.title === undefined ? old.title : title(body.title), typeof body.sort === "number" && Number.isFinite(body.sort) ? body.sort : old.sort, id);
    touch(p);
    return chapters(p);
  }],
  ["DELETE", `${P}/chapters/:id`, ({ p, id }) => transaction(() => {
    chapter(p, id);
    if (chapters(p).length < 2) throw new Invalid("A project keeps at least one chapter.");
    run("UPDATE chapters SET deletedAt=? WHERE id=?", now(), id);
    run("UPDATE projects SET chapterId=? WHERE id=? AND chapterId=?", chapters(p)[0].id, p, id);
    touch(p);
    return chapters(p);
  })],
  ["POST", `${P}/chapters/:id/undelete`, ({ p, id }) => { run("UPDATE chapters SET deletedAt=NULL WHERE id=? AND projectId=?", id, p); return chapters(p); }],
  ["GET", `${P}/chapters/:id/versions`, ({ p, id }) => { chapter(p, id); return all<{ auto: number }>("SELECT id,label,auto,at FROM chapter_versions WHERE chapterId=? ORDER BY at DESC", id).map(v => ({ ...v, auto: !!v.auto })); }],
  ["POST", `${P}/chapters/:id/versions`, ({ p, id, body }) => { keepVersion(chapter(p, id), text(body.label ?? "", 200).trim() || "Saved version", false); return {}; }],
  ["POST", `${P}/chapters/:id/versions/:sub`, ({ p, id, sub }) => transaction(() => {
    const old = chapter(p, id), version = found(one<{ doc: string }>("SELECT doc FROM chapter_versions WHERE id=? AND chapterId=?", sub, id));
    keepVersion(old, "Before restoring", false);
    run("UPDATE chapters SET doc=?,rev=rev+1,updatedAt=? WHERE id=?", version.doc, now(), id);
    touch(p);
    return { ...chapter(p, id), doc: JSON.parse(version.doc) };
  })],

  ["POST", `${P}/messages`, ({ p, body }) => talk(p, body.text, body.context ?? [], { key: body.key, offline: body.offline === true, again: body.again === true, pick: body.pick })],
  ["POST", `${P}/messages/stop`, ({ p }) => { stopCalls(p); return {}; }],
  ["POST", `${P}/preview`, ({ p, body }) => {
    const message = text(body.text ?? "", MAX_MESSAGE).trim(), { context, guide, turns } = compose(p, message, readContext(body.context ?? [])), service = choice(p);
    return { cards: context.cards.map(({ ref, id, title, kind, status, secret, why }) => ({ ref, id, title, kind, status, secret, why })), left: context.left, selection: context.selection, turns: context.turns.length, task: guide.task, set: guide.set, hash: guide.hash,
      words: turns.map(t => `${t.role === "system" ? "INSTRUCTIONS" : t.role === "user" ? "YOU" : "PARTNER"}\n${t.content}`).join("\n\n"), ceiling: service ? callEstimate(service, turns).ceiling : 0 };
  }],
  ["PATCH", `${P}/messages/:id/:sub`, ({ p, id, sub, body }) => {
    const m = toMessage(found(one<MessageRow>("SELECT * FROM messages WHERE id=? AND projectId=?", id, p)));
    const state = oneOf(body.state, ["open", "accepted", "dismissed"]);
    const proposals = m.proposals.map(x => x.id === sub ? { ...x, state } : x);
    run("UPDATE messages SET proposals=? WHERE id=?", JSON.stringify(proposals), id);
    return { ...m, proposals };
  }],

  ["GET", `${P}/drawing`, ({ p }) => ({ jobs: listJobs(p), takes: all<TakeRow>(`SELECT ${TAKE} FROM takes WHERE projectId=? ORDER BY createdAt,rowid`, p).map(toTake) })],
  ["POST", `${P}/takes`, ({ p, body }) => {
    const assetId = text(body.assetId, 64), id = randomUUID();
    found(one("SELECT 1 FROM assets WHERE id=? AND projectId=?", assetId, p));
    run(`INSERT INTO takes(${TAKE},projectId) VALUES(?,?,NULL,?,0,'import',0,'new',?,NULL,NULL,'',?)`, id, text(body.panelId, 64), assetId, now(), p);
    return toTake(one<TakeRow>(`SELECT ${TAKE} FROM takes WHERE id=?`, id)!);
  }],
  ["POST", `${P}/estimate`, ({ body }) => ({ ceiling: imageProvider().info.paid ? imageProvider().ceiling(drawRequest(body.request)) : 0 })],
  ["POST", `${P}/jobs`, ({ p, body }) => {
    const c = chapter(p, text(body.chapterId, 64)), request = drawRequest(body.request), panelId = text(body.panelId, 64);
    if (!(JSON.parse(c.doc) as Strip).sequences.some(s => s.panels.some(x => x.id === panelId))) throw new Invalid("Save the strip before drawing this picture.");
    return createJob({ projectId: p, chapterId: c.id, panelId, key: text(body.key, 100), confirmed: body.confirmed === true, request });
  }],
  ["POST", `${P}/jobs/:id/cancel`, ({ p, id }) => { found(one("SELECT 1 FROM jobs WHERE id=? AND projectId=?", id, p)); cancelJob(id); return {}; }],

  ["GET", "/usage", () => ({ provider: imageProvider().info, live: liveEnabled(), caps: caps(), spending: spending(), jobs: listJobs(), calls: listCalls(), models: textProviders().map(t => ({ ...t.info, price: t.price, priceChecked: t.priceChecked, effort: t.effort, maxOutput: t.maxOutput, blocked: t.blocked(), canCheck: !!t.check })), rehearsal: nextOutcome(),
    takes: all<{ jobId: string }>(`SELECT ${TAKE} FROM takes WHERE jobId IS NOT NULL`), titles: Object.fromEntries(all<Project>("SELECT id,title FROM projects").map(x => [x.id, x.title])) })],
  ["POST", "/usage/rehearse", ({ body }) => { rehearse(oneOf(body.outcome, OUTCOMES)); return {}; }],
  ["POST", "/usage/check/:id", async ({ id }) => {
    const service = textProvider(id);
    if (!service?.check) throw new Invalid("There’s nothing to check.");
    try { return { message: await service.check() }; } catch (e) { throw new Refused("check", e instanceof ProviderRefused ? e.message : `Couldn’t reach ${service.info.company}.`); }
  }],
  ["GET", "/compare", overview],
  ["POST", "/compare/cases", ({ body }) => ({ added: addCases(body.cases) })],
  ["DELETE", "/compare/cases/:id", ({ id }) => { run("UPDATE compare_cases SET deletedAt=? WHERE id=?", now(), id); return {}; }],
  ["POST", "/compare/estimate", ({ body }) => estimate(batchOf(body))],
  ["POST", "/compare/runs", ({ body }) => startRuns({ ...batchOf(body), confirmed: body.confirmed === true })],
  ["POST", "/compare/runs/:id/rate", ({ id, body }) => { rate(id, body); return {}; }],
  ["POST", "/compare/batches/:id/reveal", ({ id }) => { reveal(id); return {}; }],
  ["POST", "/compare/batches/:id/stop", ({ id }) => { cancelBatch(id); for (const c of all<{ callId: string }>("SELECT callId FROM compare_runs WHERE batchId=? AND status='running' AND callId IS NOT NULL", id)) stopCall(c.callId); return {}; }],
  ["GET", "/instructions/:id", ({ id }) => found(one("SELECT * FROM instruction_versions WHERE hash=?", id))],
  ["POST", "/usage/settle/:id", ({ id, body }) => { if (typeof body.usd !== "number" || body.usd < 0) throw new Invalid("Enter the amount in dollars.");
    settle(id, Math.round(body.usd * 1e6)); return {}; }],
];
const table = routes.map(([method, pattern, handler]) => ({ method, handler, parts: pattern.split("/").slice(1) }));

/** Only this app, on this computer. A page on another site can reach loopback too, so check who is asking. */
function guard(request: Request) {
  const host = request.headers.get("host") ?? "", name = host.replace(/:\d+$/, "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(name)) throw new HttpError(403, "Open Manga Studio from its local address.");
  const site = request.headers.get("sec-fetch-site");
  if (site && !["same-origin", "none"].includes(site)) throw new HttpError(403, "Requests from other sites are blocked.");
  if (request.method !== "GET" && request.headers.get("origin") !== `http://${host}`) throw new HttpError(403, "Requests from other sites are blocked.");
}
async function limited(request: Request, max: number) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    if ((size += chunk.length) > max) throw new HttpError(413, max === MAX_BYTES ? "That picture is over 20 MB." : "That is too large to save.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function handle(request: Request): Promise<Response> {
  try {
    guard(request);
    const parts = new URL(request.url).pathname.split("/").filter(Boolean).slice(1).map(decodeURIComponent);
    if (request.method === "GET" && parts[0] === "assets" && parts.length === 2) {
      const { asset, bytes } = await readAsset(parts[1]).catch(() => { throw new HttpError(404, "That picture is missing."); });
      return new Response(new Uint8Array(bytes), { headers: { "content-type": asset.mime, "x-content-type-options": "nosniff",
        "cache-control": "private, max-age=31536000, immutable", "content-security-policy": "default-src 'none'; sandbox" } });
    }
    const picture = (type: string, bytes: Buffer, cache: string) => new Response(new Uint8Array(bytes), { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": cache, "content-security-policy": "default-src 'none'; sandbox" } });
    if (request.method === "GET" && parts[0] === "library" && parts[2] === "picture" && parts.length === 3) { const { mime, bytes } = await libraryPicture(parts[1]); return picture(mime, bytes, "no-cache"); }
    if (request.method === "POST" && parts[0] === "library" && parts[2] === "picture" && parts.length === 3) return Response.json(await savePicture(parts[1], await limited(request, MAX_BYTES)));
    if (request.method === "GET" && parts[0] === "projects" && parts[2] === "sketch" && parts.length === 3) { project(parts[1]); return picture("image/webp", await sketchPicture(parts[1], new URL(request.url).searchParams), "private, max-age=600"); }
    if (request.method === "GET" && parts[0] === "projects" && parts[2] === "looks" && parts.length === 4) { project(parts[1]); return picture("image/webp", await lookPicture(parts[1], parts[3]), "private, max-age=60"); }
    if (request.method === "POST" && parts[0] === "projects" && parts[2] === "assets" && parts.length === 3) {
      project(parts[1]);
      const bytes = await limited(request, MAX_BYTES), name = decodeURIComponent(request.headers.get("x-file-name") ?? "Picture");
      return Response.json(await saveAsset(parts[1], bytes, name, "import"));
    }
    for (const route of table) {
      if (route.method !== request.method || route.parts.length !== parts.length) continue;
      const params: Record<string, string> = {};
      if (!route.parts.every((part, i) => part.startsWith(":") ? (params[part.slice(1)] = parts[i], true) : part === parts[i])) continue;
      const raw = request.method === "GET" ? "" : (await limited(request, 8 * 1024 * 1024)).toString("utf8");
      let body: unknown = {};
      try { if (raw) body = JSON.parse(raw); } catch { throw new Invalid("That could not be read."); }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Invalid("That could not be read.");
      if (params.p) project(params.p);
      return Response.json(await route.handler({ p: params.p ?? "", id: params.id ?? "", sub: params.sub ?? "", body: body as Body, request }) ?? {}, { headers: { "cache-control": "no-store" } });
    }
    throw new HttpError(404, "Not found.");
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof Invalid) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Refused) return Response.json({ error: error.message, code: error.code }, { status: 409 });
    console.error("Request failed:", request.method, new URL(request.url).pathname, error instanceof Error ? error.message : error);
    return Response.json({ error: "Something went wrong on this computer. Your last saved work is safe." }, { status: 500 });
  }
}
