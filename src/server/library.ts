import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CATEGORIES, cleared, PERMISSIONS, rank, type LibraryEntry } from "../domain/library.ts";
import { Invalid } from "../domain/strip.ts";
import { all, one, run, runtime } from "./db.ts";
import type { ReferenceRetriever } from "./engine/ports.ts";
import { inspectImage, MAX_BYTES } from "./images.ts";
import { found, HttpError, ids, oneOf, text, title, type Body, type Route } from "./input.ts";
import { saveAsset } from "./assets.ts";
import { addSamples } from "./simulated/samples.ts";
import { now, refs, REF, touch } from "./store.ts";

type Row = Omit<LibraryEntry, "tags" | "sample" | "hasPicture"> & { tags: string; sample: number; mime: string | null };
const toEntry = ({ mime, ...r }: Row): LibraryEntry => ({ ...r, tags: JSON.parse(r.tags), sample: !!r.sample, hasPicture: !!mime });
const entries = () => all<Row>("SELECT * FROM library ORDER BY sample, createdAt DESC, title").map(toEntry);
const entry = (id: string) => toEntry(found(one<Row>("SELECT * FROM library WHERE id=?", id)));
const path = (id: string) => join(runtime().library, id);
function fields(b: Body, old?: LibraryEntry) {
  const tags = b.tags === undefined ? old?.tags ?? [] : ids(b.tags, 24).map(t => text(t, 40).trim().toLowerCase()).filter(Boolean);
  return { category: b.category === undefined && old ? old.category : oneOf(b.category, CATEGORIES.map(c => c[0])), title: b.title === undefined && old ? old.title : title(b.title), notes: text(b.notes ?? old?.notes ?? "", 4000), tags: [...new Set(tags)], purpose: text(b.purpose ?? old?.purpose ?? "", 400),
    source: text(b.source ?? old?.source ?? "", 1000), credit: text(b.credit ?? old?.credit ?? "", 300), permission: b.permission === undefined ? old?.permission ?? "unknown" as const : oneOf(b.permission, PERMISSIONS.map(p => p[0])) };
}
function add(b: Body, sample = false) {
  const f = fields(b), id = randomUUID();
  run("INSERT INTO library(id,category,title,notes,tags,purpose,source,credit,permission,sample,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", id, f.category, f.title, f.notes, JSON.stringify(f.tags), f.purpose, f.source, f.credit, f.permission, sample ? 1 : 0, now(), now());
  return entry(id);
}
async function setPicture(id: string, bytes: Buffer) {
  const { mime, width, height } = inspectImage(bytes); entry(id);
  await writeFile(path(id), bytes, { mode: 0o600 });
  run("UPDATE library SET mime=?,width=?,height=?,updatedAt=? WHERE id=?", mime, width, height, now(), id);
  return entry(id);
}
export async function libraryPicture(id: string) {
  const row = one<{ mime: string | null }>("SELECT mime FROM library WHERE id=?", id);
  if (!row?.mime) throw new HttpError(404, "That entry has no picture.");
  return { mime: row.mime, bytes: await readFile(path(id)) };
}
/** A few original samples, once, so that the shelves and the search can be tried. Deleting them is final. */
const holder = globalThis as typeof globalThis & { __samples?: Promise<void> };
const samples = () => one("SELECT 1 FROM studio_flags WHERE name='samples'") ? Promise.resolve() : holder.__samples ??= (async () => {
  run("INSERT OR IGNORE INTO studio_flags VALUES('samples','1')");
  await addSamples(async (b, picture) => { await setPicture(add(b, true).id, picture); });
})().catch(e => console.error("Samples:", (e as Error).message)).finally(() => { holder.__samples = undefined; });

export const libraryRetriever: ReferenceRetriever = {
  info: { id: "word-search", name: "Reference search", simulated: true, does: "Finds matching entries in your reference library" },
  async find({ text: words, prefer, limit }) { await samples(); return rank(entries(), words, prefer, limit).map(({ entry: e, why }) => ({ entry: e, why })); },
};
export const libraryRoutes: Route[] = [
  ["GET", "/library", async () => { await samples(); return entries(); }],
  ["POST", "/library", ({ body }) => add(body)],
  ["PATCH", "/library/:id", ({ id, body }) => {
    const f = fields(body, entry(id));
    run("UPDATE library SET category=?,title=?,notes=?,tags=?,purpose=?,source=?,credit=?,permission=?,updatedAt=? WHERE id=?", f.category, f.title, f.notes, JSON.stringify(f.tags), f.purpose, f.source, f.credit, f.permission, now(), id);
    return entry(id);
  }],
  ["DELETE", "/library/:id", async ({ id }) => { entry(id); run("DELETE FROM library WHERE id=?", id); await unlink(path(id)).catch(() => {}); return {}; }],
  ["DELETE", "/library", async () => { const gone = entries().filter(e => e.sample); for (const e of gone) { run("DELETE FROM library WHERE id=?", e.id); await unlink(path(e.id)).catch(() => {}); } return { removed: gone.length }; }],
  // Using an entry copies it into the project, so later library edits can't change finished work.
  ["POST", "/projects/:p/library/:id/use", async ({ p, id }) => {
    const e = entry(id);
    if (!cleared(e.permission)) throw new Invalid("This entry isn’t cleared for use yet. Set its permission first.");
    const { bytes } = await libraryPicture(id), asset = await saveAsset(p, bytes, e.title, "library");
    run(`INSERT INTO refs(${REF},projectId) VALUES(?,NULL,?,'art style',?,'idea',NULL,?,'','',?)`, randomUUID(), asset.id, e.title, now(), p);
    touch(p); return refs(p);
  }],
];
export const savePicture = setPicture, LIBRARY_MAX = MAX_BYTES;
