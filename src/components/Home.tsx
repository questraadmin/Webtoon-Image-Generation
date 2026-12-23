"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { IDEAS, SAMPLES } from "../domain/samples.ts";
import { newPanel, newSequence, STRIP_WIDTH, TONES } from "../domain/strip.ts";
import type { Asset, Cover, Project, ProjectStatus, ProviderInfo } from "../domain/types.ts";
import { ago, api, assetUrl, upload } from "./client.ts";
import { Commit, Icon, Menu, Modal, pickFiles, useToast } from "./ui.tsx";

type Entry = Project & { chapterCount: number; chapterTitle: string | null; cover: Cover };
const WHERE = { map: "Story Map", refs: "References", workshop: "Workshop", read: "Reader" };

export function Home() {
  const router = useRouter(), toast = useToast(), box = useRef<HTMLTextAreaElement>(null);
  const [data, setData] = useState<{ projects: Entry[]; provider: ProviderInfo } | null>(null);
  const [error, setError] = useState(""), [idea, setIdea] = useState(""), [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false), [shelf, setShelf] = useState<ProjectStatus>("active"), [find, setFind] = useState("");
  // The dice puts a ready idea in the box, a different one each roll. Fixed text, no model involved.
  const [turn, setTurn] = useState(0);
  const [page, setPage] = useState<"home" | "library" | "explore">("home");
  // The left menu folds to icons to give the page more room. The choice is remembered on this computer.
  const [slim, setSlim] = useState(false);
  useEffect(() => { queueMicrotask(() => setSlim(localStorage.getItem("ms-menu") === "slim")); }, []);
  const fold = () => { const next = !slim; setSlim(next); localStorage.setItem("ms-menu", next ? "slim" : "wide"); };
  const open = (to: typeof page) => { setPage(to); setFind(""); if (to !== "library") setShelf("active"); };
  const [deleting, setDeleting] = useState<Entry | null>(null), [typed, setTyped] = useState(""), [renaming, setRenaming] = useState("");
  const load = useCallback(() => api<{ projects: Entry[]; provider: ProviderInfo }>("GET", "/home").then(d => { setData(d); setError(""); }, e => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  async function begin(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try { router.push(`/p/${await work()}`); } catch (e) { toast.show((e as Error).message, { bad: true }); setBusy(false); void load(); }
  }
  const start = () => begin(async () => {
    const { id } = await api<{ id: string }>("POST", "/projects", { idea, plan: true });
    for (const file of files) { const a = await upload<Asset>(id, file); await api("POST", `/projects/${id}/refs`, { assetId: a.id, role: "other", label: a.name.replace(/\.\w+$/, "") }); }
    return id;
  });
  const importStrip = async () => {
    const chosen = await pickFiles(true);
    if (!chosen.length) return;
    await begin(async () => {
      const { id } = await api<{ id: string }>("POST", "/projects", { title: chosen[0].name.replace(/\.\w+$/, "") });
      const chapterId = (await api<{ project: Project }>("GET", `/projects/${id}`)).project.chapterId;
      const seq = newSequence({ title: "Imported artwork" });
      for (const file of chosen) {
        const a = await upload<Asset>(id, file), panel = newPanel({ assetId: a.id, h: Math.round(STRIP_WIDTH * a.height / a.width), gap: seq.panels.length ? 40 : 0, alt: a.name });
        panel.takeId = (await api<{ id: string }>("POST", `/projects/${id}/takes`, { panelId: panel.id, assetId: a.id })).id;
        seq.panels.push(panel);
      }
      await api("PUT", `/projects/${id}/chapters/${chapterId}`, { rev: 1, doc: { v: 1, sequences: [seq] } });
      await api("PATCH", `/projects/${id}`, { view: "workshop" });
      return id;
    });
  };
  const setCover = async (p: Entry) => {
    const [file] = await pickFiles(false);
    if (!file) return;
    try { const made = await upload<Asset>(p.id, file); await change(p, { coverId: made.id }, "Cover set.", { coverId: p.coverId }); } catch (e) { toast.show((e as Error).message, { bad: true }); }
  };
  const change = async (p: Entry, body: object, text: string, undo?: object) => {
    try { await api("PATCH", `/projects/${p.id}`, body); await load();
      toast.show(text, undo ? { undo: () => { void api("PATCH", `/projects/${p.id}`, undo).then(load); } } : {}); } catch (e) { toast.show((e as Error).message, { bad: true }); }
  };

  const projects = data?.projects ?? [], count = (s: ProjectStatus) => projects.filter(p => p.status === s).length;
  const shown = projects.filter(p => p.status === shelf && p.title.toLowerCase().includes(find.trim().toLowerCase()));
  const latest = projects.find(p => p.status === "active");
  const can = idea.trim() || files.length;
  // Your own stories come first. Examples lead only while the shelf is empty.
  const examples = <section className="shelf examples" aria-labelledby="examples-title"><div><h2 id="examples-title" className="t16 w6">Start from an example</h2>
        <p className="c2">Open one, move things around, change anything. It becomes your own copy.</p></div>
        <ul className="samples">{SAMPLES.map(x => <li key={x.id}><button className="sample" disabled={busy} style={{ "--a": x.art[0], "--b": x.art[1] } as React.CSSProperties}
          onClick={() => begin(async () => (await api<{ id: string }>("POST", "/projects", { sample: x.id })).id)}>
          <span className="sample-art" aria-hidden="true"><i /><i /><i /><b>{x.title}</b></span>
          <span className="sample-text"><span className="tag">{x.genre}</span><strong>{x.title}</strong><span className="c2">{x.line}</span>
            <span className="c3 t12">{x.cards.length} cards on the board</span></span></button></li>)}</ul></section>;
  return <div className={"room home" + (slim ? " slim" : "")}>
    <aside className="gp side">
      <div className="brand"><span className="mark" aria-hidden="true" /><span className="brand-name">Manga Studio</span>
        <button className="btn q ic sm menu-fold" aria-label={slim ? "Open the menu" : "Collapse the menu"} title={slim ? "Open the menu" : "Collapse the menu"} aria-expanded={!slim} onClick={fold}><Icon name={slim ? "layout-sidebar-left-expand" : "layout-sidebar-left-collapse"} /></button></div>
      <nav aria-label="Main">
        <button className="row" title="Home" aria-current={page === "home" ? "page" : undefined} onClick={() => open("home")}><Icon name="home" /><span className="row-text">Home</span></button>
        <button className="row" title="Create" onClick={() => { open("home"); setTimeout(() => box.current?.focus()); }}><Icon name="sparkles" /><span className="row-text">Create</span></button>
        <button className="row" title="Library" aria-current={page === "library" ? "page" : undefined} onClick={() => open("library")}><Icon name="books" /><span className="row-text">Library</span><span className="count">{count("active") || ""}</span></button>
        <button className="row" title="Explore" aria-current={page === "explore" ? "page" : undefined} onClick={() => open("explore")}><Icon name="compass" /><span className="row-text">Explore</span></button></nav>
      {projects.some(x => x.status === "active") && <div className="recent"><h2 className="c3 t12">Recent</h2>{projects.filter(x => x.status === "active").slice(0, 5).map(x => x === latest
        ? <Link key={x.id} className="row latest" href={`/p/${x.id}`} aria-label={`Continue in ${WHERE[x.view]}: ${x.title}`}><i className="swatch" style={tint(x.id)}>{x.coverId && <Art id={x.coverId} />}</i>
          <span className="latest-text"><span className="c3 t12">Pick up where you left off</span><strong>{x.title}</strong></span><Icon name="arrow-right" size={16} /></Link>
        : <Link key={x.id} className="row" href={`/p/${x.id}`} tabIndex={-1} aria-hidden="true"><i className="swatch" style={tint(x.id)}>{x.coverId && <Art id={x.coverId} />}</i><span className="row-text">{x.title}</span></Link>)}</div>}
      <Link className="row foot" href="/usage"><Icon name="chart-bar" /><span className="row-text">Usage and diagnostics</span></Link>
    </aside>
    <main className={"gp stage thin page-" + page}>
      {page === "library" && <div className="library-bar"><h1 className="t28 w6">Library</h1>
        <nav aria-label="Projects" className="seg">{([["active", "Projects"], ["archived", "Archived"], ["trashed", "Trash"]] as const).map(([key, name]) =>
          <button key={key} aria-pressed={shelf === key} onClick={() => setShelf(key)}>{name}{count(key) ? ` ${count(key)}` : ""}</button>)}</nav>
        <input className="inp" type="search" aria-label="Search projects" placeholder="Search your stories" value={find} onChange={e => setFind(e.target.value)} /></div>}
      {page === "home" && <section className={"hero" + (projects.length ? "" : " first")}>
        <div className="hero-copy">
        <h1>Make any story<br className="hero-break" /> you can imagine</h1>
        <p className="c2">Start with a sentence, a scene or a picture.</p>
        <form className="g3 prompt" onSubmit={e => { e.preventDefault(); if (can) void start(); }}>
          <textarea ref={box} aria-label="Your story idea" rows={3} maxLength={20000} value={idea} placeholder="Describe your idea" onChange={e => setIdea(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (can) void start(); } }} />
          {files.length > 0 && <ul className="chips">{files.map((f, i) => <li key={i} className="chip g1"><Icon name="photo" size={14} />{f.name}
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter(x => x !== f))}><Icon name="x" size={12} /></button></li>)}</ul>}
          <div className="bar"><button type="button" className="btn sm word" title="Add reference pictures" onClick={async () => { const more = await pickFiles(true); setFiles(x => [...x, ...more]); }}><Icon name="photo" />Add references</button>
            <button type="button" className="btn sm dice" aria-label="Roll an idea" title="Roll an idea" onClick={() => { const next = turn + 1; setTurn(next); setIdea(IDEAS[(next * 3) % IDEAS.length]); box.current?.focus(); }}><Icon name="dice-5" /></button>
            <span className="grow" /><button className="btn p" disabled={!can || busy}>{busy ? "Starting…" : "Start"}</button></div>
        </form>
        <div className="bar wrap hero-actions"><button className="btn blank-start" disabled={busy} onClick={() => begin(async () => (await api<{ id: string }>("POST", "/projects", { view: "workshop" })).id)}><Icon name="plus" />Blank project</button>
          <button className="btn q" disabled={busy} onClick={importStrip}><Icon name="upload" />Import artwork</button></div>
        </div>
      </section>}
      {page === "explore" && examples}
      {error && <div className="notice" role="alert">{error}<button className="btn sm" onClick={load}>Try again</button></div>}
      {!data && !error && <p className="c2 pad" role="status">Opening your projects…</p>}
      {data && page === "library" && <section className="shelf mine"><h2 className="sr">{{ active: "Projects", archived: "Archived", trashed: "Trash" }[shelf]}</h2>
        {!shown.length && <p className="c2">{find ? "No project has that title." : { active: "No projects here.", archived: "Archived projects appear here. They keep everything.", trashed: "Trash is empty." }[shelf]}</p>}
        <ul className="books">{shown.map(p => { const lead = shelf === "active" && p === latest && !find; return <li key={p.id} className={"book" + (lead ? " lead" : "")}>
          <Link href={`/p/${p.id}`} tabIndex={-1} aria-hidden="true" className="cover" style={tint(p.id)}>{p.coverId ? <Art id={p.coverId} /> : <StripCover cover={p.cover} />}</Link>
          <div className="book-text">{lead && <span className="c2">Pick up where you left off</span>}{renaming === p.id ? <Commit label="Project title" value={p.title} maxLength={200} onSave={t => { setRenaming(""); void change(p, { title: t }, "Renamed."); }} /> : <Link href={`/p/${p.id}`} className="book-title">{p.title}</Link>}
            {lead && p.cover.line && <p className="c2 clamp">{p.cover.line}</p>}<span className="c2 t12">Edited {ago(p.updatedAt)}</span>
            {lead && <Link href={`/p/${p.id}`} className="btn p">Continue in {WHERE[latest.view]}</Link>}</div>
          <Menu label={`Options for ${p.title}`} items={[
            ...(shelf === "active" ? [{ label: "Rename", icon: "pencil", run: () => setRenaming(p.id) },
              { label: p.coverId ? "Change the cover" : "Choose a cover", icon: "photo", run: () => void setCover(p) },
              ...(p.coverId ? [{ label: "Remove the cover", icon: "photo-off", run: () => change(p, { coverId: null }, "Cover removed.", { coverId: p.coverId }) }] : []),
              { label: "Duplicate", icon: "copy", run: () => { void api("POST", `/projects/${p.id}/duplicate`).then(() => { toast.show("Duplicated with its pictures and history."); return load(); }, e => toast.show(e.message, { bad: true })); } },
              { label: "Archive", icon: "archive", run: () => change(p, { status: "archived" }, "Archived.", { status: "active" }) }] : [{ label: "Move back to projects", icon: "arrow-back-up", run: () => change(p, { status: "active" }, "Moved back to your projects.") }]),
            shelf === "trashed" ? { label: "Delete forever", icon: "trash", danger: true, run: () => { setTyped(""); setDeleting(p); } }
              : { label: "Move to Trash", icon: "trash", danger: true, run: () => change(p, { status: "trashed" }, "Moved to Trash.", { status: p.status }) }]} />
        </li>; })}</ul></section>}
    </main>
    {deleting && <Modal title="Delete this project forever?" onClose={() => setDeleting(null)}>
      <p>This removes <strong>{deleting.title}</strong>, including its story, pictures and every saved version. It can’t be undone.</p>
      <form className="stack" onSubmit={async e => { e.preventDefault(); try { await api("DELETE", `/projects/${deleting.id}`, { confirm: typed }); setDeleting(null); toast.show("Deleted."); await load(); } catch (x) { toast.show((x as Error).message, { bad: true }); } }}>
        <label className="field">Type the title to confirm<input className="inp" value={typed} onChange={e => setTyped(e.target.value)} /></label>
        <div className="bar end"><button type="button" className="btn" onClick={() => setDeleting(null)}>Keep it</button><button className="btn danger" disabled={typed !== deleting.title}>Delete forever</button></div></form></Modal>}
    {toast.node}
  </div>;
}
/** A project's cover is the top of its own chapter, drawn from the real layout. */
/** A steady warm colour for each story, so one without pictures still has a cover of its own. */
function tint(id: string) {
  let n = 0; for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) % 997;
  return { "--h": String([18, 32, 348, 8, 44, 328, 268][n % 7]), "--h2": String([340, 12, 24, 44, 8, 20, 330][n % 7]) } as React.CSSProperties;
}
/** The cover the creator chose. */
// eslint-disable-next-line @next/next/no-img-element -- Private local files; the image optimizer would keep a second copy.
const Art = ({ id }: { id: string }) => <img className="cover-art" src={assetUrl(id)} alt="" />;
function StripCover({ cover: { line, bands, panels } }: { cover: Cover }) {
  if (!panels.length) return <span className="cover-line">{line || "Nothing written yet"}</span>;
  const x = (n: number) => `${n / STRIP_WIDTH * 100}%`, y = (n: number) => `${n / 1300 * 100}%`;
  return <span className="cover-strip" aria-hidden="true">{bands.map((b, i) => <i key={i} style={{ top: y(b.y), height: y(b.h), width: "100%", background: b.color }} />)}
    {panels.map((p, i) => <i key={i} style={{ left: x(p.x), top: y(p.y), width: x(p.w), height: y(p.h), background: TONES[p.tone] }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Private local files; the image optimizer would keep a second copy. */}
      {p.assetId && <img src={assetUrl(p.assetId)} alt="" />}</i>)}</span>;
}
