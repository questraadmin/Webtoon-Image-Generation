import "@fontsource-variable/inter";
import "@fontsource/comic-neue/latin-700.css";
import "@fontsource/bangers/latin.css";
import "@tabler/icons-webfont/dist/tabler-icons-outline.min.css";
import "../src/app/globals.css";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Compare } from "../src/components/Compare.tsx";
import { Home } from "../src/components/Home.tsx";
import { Project } from "../src/components/Project.tsx";
import { ReadPage } from "../src/components/ReadPage.tsx";
import { Usage } from "../src/components/Usage.tsx";
import { handle } from "../src/server/api.ts";
import { ProviderRefused } from "../src/server/providers/types.ts";
import { setTextProviders, textProviders } from "../src/server/text/index.ts";
import type { TextProvider } from "../src/server/text/types.ts";
import { files, openStore } from "./shims/fs.js";
import { saveNow, startSql } from "./shims/sqlite.js";

type Sample = (input: { role: string; content: string }[], options: object) => Promise<{ text: string; truncated: boolean }>;
type Host = typeof globalThis & { claude?: { use: (name: string) => Promise<unknown> }; studioFetch?: unknown; __studioSave?: unknown; __studioAsset?: unknown };
const host = globalThis as Host, HOME = "127.0.0.1";

// The app's own server code answers here. Every other address is refused.
host.studioFetch = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string | Blob } = {}) => {
  if (!url.startsWith("/api/")) throw new Error("This page can’t reach other services.");
  const { method = "GET", body } = init, head: Record<string, string> = { ...init.headers, host: HOME, origin: "http://" + HOME };
  const bytes = body === undefined ? null : typeof body === "string" ? new TextEncoder().encode(body) : new Uint8Array(await body.arrayBuffer());
  return handle({ method, url: "http://" + HOME + url, headers: { get: (n: string) => head[n.toLowerCase()] ?? null }, body: bytes && [bytes] } as unknown as Request);
};
const urls = new Map<string, string>();
host.__studioAsset = (id: string) => {
  let url = urls.get(id); const bytes = files.get(`/app/runtime/assets/${id}`);
  if (!url && bytes) urls.set(id, url = URL.createObjectURL(new Blob([bytes])));
  return url ?? "data:,";
};
// Pictures the server draws on request have an /api address. Fetch those from the server in this page and show the result.
const wanted = new WeakMap<HTMLImageElement, string>(), drawn = new Map<string, Promise<string>>(), plain = HTMLImageElement.prototype.setAttribute, src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
function show(img: HTMLImageElement, url: string) {
  wanted.set(img, url);
  if (!url.startsWith("/api/")) { src.set!.call(img, url); return; }
  if (!drawn.has(url)) {
    if (drawn.size > 300) drawn.clear();
    drawn.set(url, (host.studioFetch as (u: string) => Promise<Response>)(url).then(async r => { if (!r.ok) throw new Error(); return URL.createObjectURL(await r.blob()); }));
  }
  drawn.get(url)!.then(ready => { if (wanted.get(img) === url) src.set!.call(img, ready); }, () => { drawn.delete(url); img.dispatchEvent(new Event("error")); });
}
HTMLImageElement.prototype.setAttribute = function (name: string, value: string) { if (name === "src") show(this, String(value)); else plain.call(this, name, value); };
Object.defineProperty(HTMLImageElement.prototype, "src", { ...src, set(this: HTMLImageElement, v: string) { show(this, String(v)); } });
host.__studioSave = async (data: Blob, filename: string) => {
  const downloads = await host.claude?.use("downloads") as { save: (f: { filename: string; data: Blob }) => Promise<unknown> } | null | undefined;
  if (!downloads) throw new Error("Files can’t be saved from this view.");
  try { await downloads.save({ filename, data }); } catch { throw new Error("The file wasn’t saved."); }
};

// Claude stands in as the partner here, through the viewer's own account.
const pending = (host.claude?.use("sample") ?? Promise.resolve(null)).catch(() => null) as Promise<Sample | null>;
let missing = !host.claude;
const claude: TextProvider = {
  info: { id: "claude", name: "Claude", company: "Anthropic", model: "claude", paid: false, terms: "Uses your own Claude account and its limits. For trying the app, not one of the models being compared." },
  price: null, priceChecked: "", maxOutput: 4000, effort: "standard", blocked: () => missing ? "Not available in this view" : null,
  async send({ turns }, signal) {
    const sample = await pending;
    if (!sample) throw new ProviderRefused("unavailable", "Claude isn’t available in this view.");
    const [system, first, ...rest] = turns;
    try {
      const r = await sample([{ role: "user", content: `${system.content}\n\n---\n\n${first.content}` }, ...rest], { cache: false, signal });
      return { text: r.text, cutShort: r.truncated, model: "claude", usage: null };
    } catch (e) {
      const { code } = e as { code?: string };
      if (code === "not_granted") throw new ProviderRefused(code, "Claude needs your permission to answer here. Try again and choose Allow.");
      if (code === "rate_limited") throw new ProviderRefused(code, "Claude is busy or your limit was reached. Wait a little before trying again.");
      throw e;
    }
  },
};
const elsewhere = textProviders().map(p => p.info.paid ? { ...p, blocked: () => "Installed app only" } : p), use = () => setTextProviders([...elsewhere.filter(p => p.info.simulated), claude, ...elsewhere.filter(p => !p.info.simulated)], "simulated");
use(); void pending.then(s => { if (!s) { missing = true; use(); } });

function App() {
  const [hash, setHash] = useState(location.hash), [note, setNote] = useState(() => { try { return !localStorage.getItem("note"); } catch { return true; } }), [trouble, setTrouble] = useState("");
  const read = () => { setNote(false); try { localStorage.setItem("note", "1"); } catch { /* shown again next time */ } };
  useEffect(() => { const f = () => { setHash(location.hash); if (location.hash.startsWith("#p-")) read(); }, t = (e: Event) => setTrouble((e as CustomEvent<string>).detail); addEventListener("hashchange", f); addEventListener("studio-trouble", t); return () => { removeEventListener("hashchange", f); removeEventListener("studio-trouble", t); }; }, []);
  const id = hash.match(/^#p-([0-9a-f-]{36})$/)?.[1], reading = hash.match(/^#read\/([0-9a-f-]{36})(?:\?|$)/)?.[1], home = !id && !reading && hash !== "#usage" && hash !== "#compare";
  return <>{id ? <Project key={id} id={id} /> : reading ? <ReadPage key={reading} id={reading} /> : hash === "#usage" ? <Usage /> : hash === "#compare" ? <Compare /> : <Home />}
    {trouble ? <div className="g2 web-note" role="alert"><p>{trouble}</p></div> : note && home && <div className="g2 web-note" role="note"><p>Test version. Your work is saved only in this browser. Every answer and picture is simulated, and nothing costs money.</p><button className="btn sm" onClick={read}>Got it</button></div>}</>;
}
const say = (text: string) => { document.getElementById("start")!.textContent = text; };
async function start() {
  const trouble = (text: string) => dispatchEvent(new CustomEvent("studio-trouble", { detail: text }));
  let kept = true;
  try { await openStore(() => trouble("The latest change couldn’t be saved in this browser. It may be out of space.")); } catch { kept = false; }
  await startSql();
  addEventListener("pagehide", () => void saveNow()); document.addEventListener("visibilitychange", () => { if (document.hidden) void saveNow().catch(() => {}); });
  createRoot(document.getElementById("root")!).render(<App />);
  if (!kept) setTimeout(() => trouble("This browser isn’t letting the page keep anything. Your work will be gone when you close it."), 500);
}
// Two tabs would overwrite each other's file, so only one may be open.
const begin = () => start().catch(e => { console.error(e); say("Manga Studio couldn’t open in this browser. Try reloading the page."); });
if (navigator.locks) navigator.locks.request("manga-studio", { ifAvailable: true }, lock => {
  if (lock) { void begin(); return new Promise(() => {}); }
  say("Manga Studio is already open in another tab. Close it there and this page will continue.");
  void navigator.locks.request("manga-studio", () => { void begin(); return new Promise(() => {}); });
}).catch(() => void begin()); else void begin();
