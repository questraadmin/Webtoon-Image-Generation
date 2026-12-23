// Files live in memory and are copied to IndexedDB, in this browser only.
import { Buffer } from "buffer/";
export const files = new Map();
let store = null, trouble = () => {};
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const table = mode => store.transaction("files", mode).objectStore("files");
export async function openStore(onTrouble) {
  trouble = onTrouble;
  const r = indexedDB.open("manga-studio", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("files");
  store = await ask(r);
  const [keys, values] = await Promise.all([ask(table("readonly").getAllKeys()), ask(table("readonly").getAll())]);
  keys.forEach((k, i) => files.set(k, values[i]));
}
export async function put(path, bytes) { files.set(path, bytes); if (store) try { await ask(table("readwrite").put(bytes, path)); } catch (e) { trouble(e); throw e; } }
const plain = b => new Uint8Array(b);
for (const [k, v] of Object.entries(__GUIDES__)) files.set(k, v);
export const existsSync = p => files.has(p) || [...files.keys()].some(k => k.startsWith(p + "/"));
export const mkdirSync = () => {};
export const copyFileSync = (a, b) => { void put(b, files.get(a)).catch(() => {}); };
export const readFileSync = p => files.get(p);
export const readdirSync = p => [...new Set([...files.keys()].filter(k => k.startsWith(p + "/")).map(k => k.slice(p.length + 1).split("/")[0]))].map(name => ({ name, isDirectory: () => !files.has(`${p}/${name}`) }));
export const writeFile = (p, b) => put(p, plain(b));
export async function copyFile(a, b) {
  if (!files.has(a)) throw new Error("Missing file");
  await put(b, files.get(a));
}
export const readFile = async p => { if (!files.has(p)) throw new Error("Missing file"); return Buffer.from(files.get(p)); };
export const unlink = async p => { files.delete(p); if (store) await ask(table("readwrite").delete(p)); };
