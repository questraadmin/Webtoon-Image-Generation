import { randomUUID } from "node:crypto";
import { stripAssetIds, type Strip } from "../domain/strip.ts";
import type { Release } from "../domain/types.ts";
import { listAssets } from "./assets.ts";
import { all, one, run, transaction } from "./db.ts";
import { found, HttpError, text, title, type Route } from "./input.ts";
import { Invalid } from "../domain/strip.ts";
import { chapter, chapters, now, project, releases, touch } from "./store.ts";

// Simulated publishing. A release is a frozen copy on this computer that only the
// reader page shows. A real destination would be another adapter behind publish().

type Row = Release & { doc: string };
const live = (p: string) => all<Row>("SELECT r.* FROM releases r JOIN chapters c ON c.id=r.chapterId WHERE r.projectId=? AND r.endedAt IS NULL AND c.deletedAt IS NULL ORDER BY c.sort", p);

export const publishingRoutes: Route[] = [
  ["POST", "/projects/:p/chapters/:id/publish", ({ p, id, body }) => transaction(() => {
    const c = chapter(p, id), doc = JSON.parse(c.doc) as Strip, panels = doc.sequences.flatMap(q => q.panels);
    if (!panels.length) throw new Invalid("There’s nothing to read yet.");
    if (panels.some(x => !x.assetId)) throw new Invalid("Some pictures aren’t drawn yet. Draw them or take them out first.");
    run("UPDATE releases SET endedAt=? WHERE chapterId=? AND endedAt IS NULL", now(), id);
    run("INSERT INTO releases(id,projectId,chapterId,title,note,doc,chapterRev,at) VALUES(?,?,?,?,?,?,?,?)", randomUUID(), p, id, title(body.title ?? c.title), text(body.note ?? "", 500), c.doc, c.rev, now());
    touch(p); return releases(p);
  })],
  ["POST", "/projects/:p/chapters/:id/unpublish", ({ p, id }) => { chapter(p, id); run("UPDATE releases SET endedAt=? WHERE chapterId=? AND endedAt IS NULL", now(), id); touch(p); return releases(p); }],
  /** What a reader would see: published chapters only, and nothing about the draft. */
  ["GET", "/shelf/:p", ({ p }) => {
    const x = project(p), list = live(p);
    return { title: x.title, series: x.series, coverId: x.series.coverAssetId ?? (list[0] ? stripAssetIds(JSON.parse(list[0].doc))[0] ?? null : null), chapters: list.map((r, i) => ({ id: r.chapterId, number: i + 1, title: r.title, note: r.note, at: r.at })) };
  }],
  ["GET", "/shelf/:p/:id", ({ p, id }) => {
    const r = found(live(p).find(x => x.chapterId === id)), doc = JSON.parse(r.doc) as Strip, used = new Set(stripAssetIds(doc));
    // Briefs and notes are the creator's, so they stay behind.
    for (const q of doc.sequences) { q.title = ""; q.sceneId = null; for (const panel of q.panels) { panel.brief = ""; panel.direction = null; panel.takeId = null; } }
    return { title: r.title, doc, assets: listAssets(p).filter(a => used.has(a.id)).map(({ id, width, height }) => ({ id, width, height })) };
  }],
  /** The same page, for the creator to check a draft before it goes anywhere. */
  ["GET", "/shelf/:p/:id/draft", ({ p, id }) => {
    const c = chapter(p, id), doc = JSON.parse(c.doc) as Strip, used = new Set(stripAssetIds(doc)); if (!chapters(p).length) throw new HttpError(404, "Not found.");
    return { title: c.title, doc, assets: listAssets(p).filter(a => used.has(a.id)).map(({ id, width, height }) => ({ id, width, height })), published: !!one("SELECT 1 FROM releases WHERE chapterId=? AND endedAt IS NULL", id) };
  }],
];
