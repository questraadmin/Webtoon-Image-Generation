"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { newPanel, newSequence, STRIP_WIDTH, TONES } from "../domain/strip.ts";
import type { Asset, Cover, Project, ProjectStatus, ProviderInfo } from "../domain/types.ts";
import { ago, api, assetUrl, upload } from "./client.ts";
import { Commit, Icon, Menu, Modal, pickFiles, useToast } from "./ui.tsx";

type Entry = Project & { chapterCount: number; chapterTitle: string | null; cover: Cover };
const SPARKS = ["Two rival bakers share one oven", "A thief who only steals bad memories", "A radio operator hears her own voice, one second early", "The shrine cleaner sweeps up a god", "A postman delivers letters nobody has written yet"];
const WHERE = { map: "Story", cast: "Cast", refs: "Look", workshop: "Chapter", read: "Read" };

export function Home() {
  const router = useRouter(), toast = useToast(), box = useRef<HTMLTextAreaElement>(null);
  const [data, setData] = useState<{ projects: Entry[]; provider: ProviderInfo } | null>(null);
  const [error, setError] = useState(""), [idea, setIdea] = useState(""), [files, setFiles] = useState<File[]>([]), [spark, setSpark] = useState(0);
  const [busy, setBusy] = useState(false), [shelf, setShelf] = useState<ProjectStatus>("active"), [find, setFind] = useState("");
  const [deleting, setDeleting] = useState<Entry | null>(null), [typed, setTyped] = useState(""), [renaming, setRenaming] = useState("");
  const load = useCallback(() => api<{ projects: Entry[]; provider: ProviderInfo }>("GET", "/home").then(d => { setData(d); setError(""); }, e => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  async function begin(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try { router.push(`/p/${await work()}`); } catch (e) { toast.show((e as Error).message, { bad: true }); setBusy(false); void load(); }
  }
  const start = () => begin(async () => {
    const { id } = await api<{ id: string }>("POST", "/projects", { idea });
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
  const change = async (p: Entry, body: object, text: string, undo?: object) => {
    try { await api("PATCH", `/projects/${p.id}`, body); await load();
      toast.show(text, undo ? { undo: () => { void api("PATCH", `/projects/${p.id}`, undo).then(load); } } : {}); } catch (e) { toast.show((e as Error).message, { bad: true }); }
  };

  const projects = data?.projects ?? [], count = (s: ProjectStatus) => projects.filter(p => p.status === s).length;
  const shown = projects.filter(p => p.status === shelf && p.title.toLowerCase().includes(find.trim().toLowerCase()));
  const latest = projects.find(p => p.status === "active");
  const can = idea.trim() || files.length;
  return <div className="room home">
    <aside className="gp side">
      <div className="brand"><span className="mark" aria-hidden="true" />Manga Studio</div>
      <input className="inp" type="search" aria-label="Search projects" placeholder="Search projects" value={find} onChange={e => setFind(e.target.value)} />
      <nav aria-label="Projects">{([["active", "home", "Projects"], ["archived", "archive", "Archived"], ["trashed", "trash", "Trash"]] as const).map(([key, icon, name]) =>
        <button key={key} className="row" aria-current={shelf === key ? "page" : undefined} onClick={() => setShelf(key)}><Icon name={icon} />{name}<span className="count">{count(key) || ""}</span></button>)}</nav>
      <Link className="row foot" href="/usage"><Icon name="chart-bar" />Usage and diagnostics</Link>
    </aside>
    <main className="gp stage thin">
      {shelf === "active" && <section className={"hero" + (projects.length ? "" : " first")}>
        <h1 className="t28 w6">What’s the story?</h1>
        <p className="c2">Start with a sentence, a scene or a picture. Nothing else is needed yet.</p>
        <form className="g3 prompt" onSubmit={e => { e.preventDefault(); if (can) void start(); }}>
          <textarea ref={box} aria-label="Your story idea" rows={3} maxLength={20000} value={idea} placeholder={SPARKS[spark % SPARKS.length]} onChange={e => setIdea(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (can) void start(); } }} />
          {files.length > 0 && <ul className="chips">{files.map((f, i) => <li key={i} className="chip g1"><Icon name="photo" size={14} />{f.name}
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter(x => x !== f))}><Icon name="x" size={12} /></button></li>)}</ul>}
          <div className="bar"><button type="button" className="btn sm" onClick={async () => { const more = await pickFiles(true); setFiles(x => [...x, ...more]); }}><Icon name="photo" />Add references</button>
            <button type="button" className="btn sm" aria-label="Surprise me with an idea" title="Surprise me" onClick={() => { setIdea(SPARKS[(spark + 1) % SPARKS.length]); setSpark(spark + 1); box.current?.focus(); }}><Icon name="dice-3" /></button>
            <span className="grow" /><button className="btn ai" disabled={!can || busy}><Icon name="sparkles" />{busy ? "Starting…" : "Start"}</button></div>
        </form>
        <div className="bar mid"><button className="btn" disabled={busy} onClick={() => begin(async () => (await api<{ id: string }>("POST", "/projects", {})).id)}><Icon name="plus" />Blank project</button>
          <button className="btn" disabled={busy} onClick={importStrip}><Icon name="upload" />Import artwork</button></div>
      </section>}
      {error && <div className="notice" role="alert">{error}<button className="btn sm" onClick={load}>Try again</button></div>}
      {!data && !error && <p className="c2 pad" role="status">Opening your projects…</p>}
      {data && (projects.length > 0 || shelf !== "active") && <section className="shelf"><h2 className={shelf === "active" ? "sr" : "t16 w6"}>{{ active: "Projects", archived: "Archived", trashed: "Trash" }[shelf]}</h2>
        {!shown.length && <p className="c2">{find ? "No project has that title." : { active: "No projects here.", archived: "Archived projects appear here. They keep everything.", trashed: "Trash is empty." }[shelf]}</p>}
        <ul className="books">{shown.map(p => { const lead = shelf === "active" && p === latest && !find; return <li key={p.id} className={"book" + (lead ? " lead" : "")}>
          <Link href={`/p/${p.id}`} tabIndex={-1} aria-hidden="true" className="cover"><StripCover cover={p.cover} /></Link>
          <div className="book-text">{lead && <span className="c2">Pick up where you left off</span>}{renaming === p.id ? <Commit label="Project title" value={p.title} maxLength={200} onSave={t => { setRenaming(""); void change(p, { title: t }, "Renamed."); }} /> : <Link href={`/p/${p.id}`} className="book-title">{p.title}</Link>}
            {lead && p.cover.line && <p className="c2 clamp">{p.cover.line}</p>}<span className="c2 t12">Edited {ago(p.updatedAt)}</span>
            {lead && <Link href={`/p/${p.id}`} className="btn p">Continue in {WHERE[latest.view]}</Link>}</div>
          <Menu label={`Options for ${p.title}`} items={[
            ...(shelf === "active" ? [{ label: "Rename", icon: "pencil", run: () => setRenaming(p.id) },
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
function StripCover({ cover: { line, bands, panels } }: { cover: Cover }) {
  if (!panels.length) return <span className="cover-line">{line || "Nothing written yet"}</span>;
  const x = (n: number) => `${n / STRIP_WIDTH * 100}%`, y = (n: number) => `${n / 1300 * 100}%`;
  return <span className="cover-strip" aria-hidden="true">{bands.map((b, i) => <i key={i} style={{ top: y(b.y), height: y(b.h), width: "100%", background: b.color }} />)}
    {panels.map((p, i) => <i key={i} style={{ left: x(p.x), top: y(p.y), width: x(p.w), height: y(p.h), background: TONES[p.tone] }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Private local files; the image optimizer would keep a second copy. */}
      {p.assetId && <img src={assetUrl(p.assetId)} alt="" />}</i>)}</span>;
}
