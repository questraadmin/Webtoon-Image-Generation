import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

// Append only. Each entry moves the database one version forward.
export const migrations = [`
CREATE TABLE projects(id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL, view TEXT NOT NULL DEFAULT 'map', chapterId TEXT);
CREATE TABLE cards(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, kind TEXT NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL, sort REAL NOT NULL, rev INTEGER NOT NULL DEFAULT 1,
  needsReview INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, updatedAt INTEGER NOT NULL, deletedAt INTEGER);
CREATE INDEX cards_project ON cards(projectId);
CREATE TABLE card_versions(cardId TEXT NOT NULL REFERENCES cards ON DELETE CASCADE, rev INTEGER NOT NULL, title TEXT NOT NULL,
  body TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(cardId, rev));
CREATE TABLE links(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  fromId TEXT NOT NULL REFERENCES cards ON DELETE CASCADE, toId TEXT NOT NULL REFERENCES cards ON DELETE CASCADE,
  label TEXT NOT NULL, UNIQUE(fromId, toId));
CREATE TABLE assets(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, name TEXT NOT NULL,
  mime TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL,
  source TEXT NOT NULL, mayShare INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL);
CREATE INDEX assets_project ON assets(projectId);
CREATE TABLE refs(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE,
  cardId TEXT REFERENCES cards ON DELETE SET NULL, assetId TEXT NOT NULL REFERENCES assets ON DELETE CASCADE, role TEXT NOT NULL,
  label TEXT NOT NULL, status TEXT NOT NULL, replacesId TEXT, createdAt INTEGER NOT NULL);
CREATE TABLE chapters(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, title TEXT NOT NULL,
  sort REAL NOT NULL, rev INTEGER NOT NULL DEFAULT 1, updatedAt INTEGER NOT NULL, deletedAt INTEGER, doc TEXT NOT NULL);
CREATE TABLE chapter_versions(id TEXT PRIMARY KEY, chapterId TEXT NOT NULL REFERENCES chapters ON DELETE CASCADE,
  label TEXT NOT NULL, auto INTEGER NOT NULL, at INTEGER NOT NULL, doc TEXT NOT NULL);
CREATE TABLE messages(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, role TEXT NOT NULL,
  text TEXT NOT NULL, context TEXT NOT NULL, proposals TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE takes(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, panelId TEXT NOT NULL,
  jobId TEXT, assetId TEXT REFERENCES assets ON DELETE CASCADE, tone INTEGER NOT NULL, source TEXT NOT NULL,
  rough INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, createdAt INTEGER NOT NULL);
CREATE INDEX takes_panel ON takes(panelId);
-- Jobs are the spending record, so they outlive the project they belong to.
CREATE TABLE jobs(id TEXT PRIMARY KEY, projectId TEXT NOT NULL, chapterId TEXT NOT NULL, panelId TEXT NOT NULL,
  idempotencyKey TEXT NOT NULL UNIQUE, provider TEXT NOT NULL, model TEXT NOT NULL, status TEXT NOT NULL, request TEXT NOT NULL,
  error TEXT, errorCode TEXT, costState TEXT NOT NULL, reserved INTEGER NOT NULL, settled INTEGER,
  createdAt INTEGER NOT NULL, startedAt INTEGER, endedAt INTEGER);
CREATE INDEX jobs_project ON jobs(projectId);
`, `
ALTER TABLE projects ADD COLUMN partnerId TEXT NOT NULL DEFAULT 'offline';
-- Which outside services may read this project. Empty until the creator says so.
ALTER TABLE projects ADD COLUMN allowed TEXT NOT NULL DEFAULT '[]';
ALTER TABLE cards ADD COLUMN secret INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN meta TEXT NOT NULL DEFAULT '{}';
CREATE TABLE ai_calls(id TEXT PRIMARY KEY, projectId TEXT, purpose TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, effort TEXT NOT NULL,
  status TEXT NOT NULL, idempotencyKey TEXT NOT NULL UNIQUE, costState TEXT NOT NULL, reserved INTEGER NOT NULL, settled INTEGER, inputTokens INTEGER, cachedTokens INTEGER,
  cacheWriteTokens INTEGER, outputTokens INTEGER, reasoningTokens INTEGER, trace TEXT NOT NULL, error TEXT, errorCode TEXT, createdAt INTEGER NOT NULL, endedAt INTEGER);
CREATE TABLE instruction_versions(hash TEXT PRIMARY KEY, name TEXT NOT NULL, task TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE compare_cases(id TEXT PRIMARY KEY, title TEXT NOT NULL, task TEXT NOT NULL, message TEXT NOT NULL, cards TEXT NOT NULL, notes TEXT NOT NULL, createdAt INTEGER NOT NULL, deletedAt INTEGER);
CREATE TABLE compare_runs(id TEXT PRIMARY KEY, batchId TEXT NOT NULL, caseId TEXT NOT NULL REFERENCES compare_cases ON DELETE CASCADE, provider TEXT NOT NULL, model TEXT NOT NULL, label TEXT NOT NULL,
  instructionSet TEXT NOT NULL, instructionHash TEXT NOT NULL, status TEXT NOT NULL, reply TEXT, valid INTEGER, ms INTEGER, callId TEXT, error TEXT, scores TEXT, accepted INTEGER, notes TEXT, ratedAt INTEGER,
  revealed INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL);
`, `
ALTER TABLE projects ADD COLUMN series TEXT NOT NULL DEFAULT '{}';
ALTER TABLE projects ADD COLUMN look TEXT NOT NULL DEFAULT '{}';
ALTER TABLE cards ADD COLUMN profile TEXT NOT NULL DEFAULT '{}';
ALTER TABLE refs ADD COLUMN slot TEXT NOT NULL DEFAULT '';
ALTER TABLE refs ADD COLUMN note TEXT NOT NULL DEFAULT '';
-- How a picture was made, what the critic said, and what the creator asked for.
ALTER TABLE takes ADD COLUMN recipe TEXT;
ALTER TABLE takes ADD COLUMN review TEXT;
ALTER TABLE takes ADD COLUMN direction TEXT;
ALTER TABLE takes ADD COLUMN note TEXT NOT NULL DEFAULT '';
-- Simulated publishing: a frozen copy of a chapter, kept on this computer.
CREATE TABLE releases(id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects ON DELETE CASCADE, chapterId TEXT NOT NULL REFERENCES chapters ON DELETE CASCADE,
  title TEXT NOT NULL, note TEXT NOT NULL, doc TEXT NOT NULL, chapterRev INTEGER NOT NULL, at INTEGER NOT NULL, endedAt INTEGER);
CREATE INDEX releases_project ON releases(projectId);
-- The Visual Reference Library is shared by every project.
CREATE TABLE library(id TEXT PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL, notes TEXT NOT NULL, tags TEXT NOT NULL, purpose TEXT NOT NULL, source TEXT NOT NULL, credit TEXT NOT NULL,
  permission TEXT NOT NULL, sample INTEGER NOT NULL DEFAULT 0, mime TEXT, width INTEGER NOT NULL DEFAULT 0, height INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL);
CREATE TABLE studio_flags(name TEXT PRIMARY KEY, value TEXT NOT NULL);
`];

export function openDatabase(file: string) {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;");
  const version = Number((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version);
  if (version > migrations.length) throw new Error("This data was made by a newer version of Manga Studio.");
  if (version && version < migrations.length) {
    // Keep an untouched copy before changing the shape of someone's work.
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    const copy = `${file}.before-v${migrations.length}`;
    if (!existsSync(copy)) copyFileSync(file, copy);
  }
  for (let i = version; i < migrations.length; i++) {
    db.exec("BEGIN");
    try { db.exec(migrations[i]); db.exec(`PRAGMA user_version=${i + 1}`); db.exec("COMMIT"); }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  return db;
}

type Runtime = { db: DatabaseSync; assets: string; library: string };
const holder = globalThis as typeof globalThis & { __mangaStudio?: Runtime };

export function runtime(): Runtime {
  if (!holder.__mangaStudio) {
    const root = resolve(/* turbopackIgnore: true */ process.env.MANGA_STUDIO_DATA || "runtime");
    const assets = join(root, "assets");
    const library = join(root, "library");
    for (const folder of [assets, library]) mkdirSync(folder, { recursive: true, mode: 0o700 });
    const db = openDatabase(join(root, "studio.db"));
    // A restart loses contact with running requests. Never replay them: keep any
    // reserved money on hold until it is checked against the provider's record.
    db.prepare(`UPDATE jobs SET status='unknown', error='The app closed while this was running.', errorCode='restart', endedAt=?,
      costState=CASE costState WHEN 'reserved' THEN 'unconfirmed' ELSE costState END WHERE status IN ('queued','running')`).run(Date.now());
    db.prepare(`UPDATE ai_calls SET status='unknown', error='The app closed while this was running.', errorCode='restart', endedAt=?,
      costState=CASE costState WHEN 'reserved' THEN 'unconfirmed' ELSE costState END WHERE status='running'`).run(Date.now());
    db.prepare("UPDATE compare_runs SET status='failed', error='The app closed while this was running.' WHERE status IN ('queued','running')").run();
    holder.__mangaStudio = { db, assets, library };
  }
  return holder.__mangaStudio;
}
export const all = <T>(sql: string, ...args: SQLInputValue[]) => runtime().db.prepare(sql).all(...args) as T[];
export const one = <T>(sql: string, ...args: SQLInputValue[]) => runtime().db.prepare(sql).get(...args) as T | undefined;
export const run = (sql: string, ...args: SQLInputValue[]) => runtime().db.prepare(sql).run(...args);

let depth = 0;
/** Synchronous, so nothing else on this process can interleave. */
export function transaction<T>(work: () => T): T {
  if (depth) return work();
  const { db } = runtime();
  db.exec("BEGIN IMMEDIATE"); depth++;
  try { const result = work(); db.exec("COMMIT"); return result; }
  catch (error) { db.exec("ROLLBACK"); throw error; }
  finally { depth--; }
}
