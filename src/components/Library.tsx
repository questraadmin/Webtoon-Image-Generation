"use client";
import { useCallback, useEffect, useState } from "react";
import { CATEGORIES, categoryName, cleared, PERMISSIONS, type Category, type LibraryEntry, type Permission } from "../domain/library.ts";
import { api, sendPicture } from "./client.ts";
import { useStudio } from "./studio.ts";
import { Icon, Modal, pickFiles } from "./ui.tsx";

const picture = (e: LibraryEntry) => `/api/library/${e.id}/picture?${e.updatedAt}`;
export function Library() {
  const s = useStudio(), [list, setList] = useState<LibraryEntry[] | null>(null), [category, setCategory] = useState<Category | "all">("all"), [find, setFind] = useState(""), [open, setOpen] = useState<LibraryEntry | "new" | null>(null), [error, setError] = useState("");
  const load = useCallback(() => api<LibraryEntry[]>("GET", "/library").then(x => { setList(x); setError(""); }, e => setError((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);
  const text = find.trim().toLowerCase(), shown = (list ?? []).filter(e => (category === "all" || e.category === category) && (!text || [e.title, e.purpose, ...e.tags].join(" ").toLowerCase().includes(text)));
  if (!list) return <p className="c2" role="status">{error || "Opening the library… The first time takes a few seconds."}</p>;
  return <section className="lib" aria-label="Reference library"><nav aria-label="Kinds of reference"><button className="row" aria-current={category === "all" ? "true" : undefined} onClick={() => setCategory("all")}>Everything<span className="count">{list.length}</span></button>
    {CATEGORIES.map(([id, name]) => <button key={id} className="row" aria-current={category === id ? "true" : undefined} onClick={() => setCategory(id)}>{name}<span className="count">{list.filter(e => e.category === id).length || ""}</span></button>)}</nav>
    <div className="stack"><div className="bar wrap"><input className="inp grow" type="search" aria-label="Search the library" placeholder="Search" value={find} onChange={e => setFind(e.target.value)} /><button className="btn p" onClick={() => setOpen("new")}><Icon name="plus" />Add a reference</button></div>
      {list.some(e => e.sample) && <div className="notice quiet">Samples show how the shelves work. They were drawn by this app and aren’t artistic direction.<button className="btn sm" onClick={() => void api("DELETE", "/library").then(load).then(() => s.toast("Samples removed."))}>Remove samples</button></div>}
      <div className="lib-list">{shown.map(e => <button key={e.id} className="lib-card" onClick={() => setOpen(e)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {e.hasPicture ? <img src={picture(e)} alt="" loading="lazy" /> : <span className="no-face"><Icon name="photo" size={22} /></span>}
        <span><strong>{e.title}</strong><span className="c3 t12">{categoryName(e.category)}</span>{e.sample ? <span className="tag">Sample</span> : !cleared(e.permission) && <span className="tag warn">Not cleared</span>}</span></button>)}
        {!shown.length && <p className="c2">Nothing here yet.</p>}</div></div>
    {open && <Entry key={open === "new" ? "new" : open.id} entry={open === "new" ? null : open} start={category === "all" ? "style" : category} onClose={() => setOpen(null)} onChange={load} />}</section>;
}
function Entry({ entry: e, start, onClose, onChange }: { entry: LibraryEntry | null; start: Category; onClose: () => void; onChange: () => Promise<void> }) {
  const s = useStudio(), [f, setF] = useState({ category: e?.category ?? start, title: e?.title ?? "", purpose: e?.purpose ?? "", tags: e?.tags.join(", ") ?? "", source: e?.source ?? "", credit: e?.credit ?? "", permission: e?.permission ?? "unknown" as Permission, notes: e?.notes ?? "" }), [file, setFile] = useState<File | null>(null), [error, setError] = useState("");
  const set = (x: Partial<typeof f>) => setF({ ...f, ...x }), run = (work: () => Promise<unknown>, done: string) => work().then(async () => { await onChange(); s.toast(done); onClose(); }, x => setError((x as Error).message));
  const save = () => run(async () => { const body = { ...f, tags: f.tags.split(",") }, saved = await api<LibraryEntry>(e ? "PATCH" : "POST", e ? `/library/${e.id}` : "/library", body); if (file) await sendPicture(`/library/${saved.id}/picture`, file); }, "Saved to the library.");
  return <Modal wide title={e ? e.title : "Add a reference"} onClose={onClose}><form className="stack" onSubmit={x => { x.preventDefault(); void save(); }}><div className="ref-detail">
    <div className="stack">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {e?.hasPicture && !file && <img src={picture(e)} alt="" style={{ width: "100%", borderRadius: 12 }} />}<button type="button" className="btn" onClick={() => void pickFiles(false).then(x => x[0] && setFile(x[0]))}><Icon name="upload" />{file ? file.name : e?.hasPicture ? "Change the picture" : "Choose a picture"}</button>
      <label className="field">Notes<textarea className="inp" rows={4} maxLength={4000} value={f.notes} onChange={x => set({ notes: x.target.value })} /></label></div>
    <div className="stack"><label className="field">Title<input className="inp" required maxLength={200} value={f.title} onChange={x => set({ title: x.target.value })} /></label>
      <label className="field">Kind<select className="inp" value={f.category} onChange={x => set({ category: x.target.value as Category })}>{CATEGORIES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="field">What it’s for<input className="inp" maxLength={400} placeholder="Makes a chase feel unstable" value={f.purpose} onChange={x => set({ purpose: x.target.value })} /></label>
      <label className="field">Tags, with commas between<input className="inp" placeholder="night, rain, running" value={f.tags} onChange={x => set({ tags: x.target.value })} /></label>
      <label className="field">Where it came from<input className="inp" maxLength={1000} value={f.source} onChange={x => set({ source: x.target.value })} /></label><label className="field">Credit<input className="inp" maxLength={300} value={f.credit} onChange={x => set({ credit: x.target.value })} /></label>
      <label className="field">Are we allowed to use it?<select className="inp" value={f.permission} onChange={x => set({ permission: x.target.value as Permission })}>{PERMISSIONS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      {!cleared(f.permission) && <p className="c2 t12">Until this is cleared, the director won’t suggest it and it can’t be added to a project.</p>}</div></div>
    {error && <p role="alert" className="bad-text">{error}</p>}
    <div className="bar wrap">{e && <button type="button" className="btn danger" onClick={() => void run(() => api("DELETE", `/library/${e.id}`), "Removed from the library.")}><Icon name="trash" />Remove</button>}<span className="grow" />
      {e?.hasPicture && <button type="button" className="btn" disabled={!cleared(e.permission)} onClick={() => void run(async () => { await api("POST", `${s.path}/library/${e.id}/use`); await s.refresh(); }, "Added to this project’s moodboard.")}>Use in this project</button>}<button className="btn p">Save</button></div></form></Modal>;
}
