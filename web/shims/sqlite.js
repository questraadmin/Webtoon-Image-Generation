// The same SQLite, compiled for browsers. Offers the few calls the app uses.
import { files, put } from "./fs.js";
let SQL = null, current = null, timer = 0;
export const startSql = async () => { SQL = await globalThis.initSqlJs(); };
export function saveNow() { if (!current || !timer) return Promise.resolve(); clearTimeout(timer); timer = 0; const bytes = current.raw.export(); current.raw.run("PRAGMA foreign_keys=ON"); return put(current.path, bytes); }
export class DatabaseSync {
  constructor(path) { this.path = path; const old = files.get(path); this.raw = new SQL.Database(old ? new Uint8Array(old) : undefined); current = this; }
  changed() { timer ||= setTimeout(() => void saveNow().catch(() => {}), 200); }
  exec(sql) { this.raw.exec(sql); this.changed(); }
  prepare(sql) {
    const use = (args, work) => { const s = this.raw.prepare(sql); try { s.bind(args.map(a => a === undefined ? null : a)); return work(s); } finally { s.free(); } };
    return { all: (...a) => use(a, s => { const rows = []; while (s.step()) rows.push(s.getAsObject()); return rows; }), get: (...a) => use(a, s => s.step() ? s.getAsObject() : undefined),
      run: (...a) => use(a, s => { s.step(); this.changed(); return { changes: this.raw.getRowsModified() }; }) };
  }
  close() { this.raw.close(); }
}
