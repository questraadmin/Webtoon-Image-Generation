"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findPanel, mapPanel } from "../domain/strip.ts";
import type { Asset, ContextItem, Snapshot, View } from "../domain/types.ts";
import { api, upload } from "./client.ts";
import { CardEditor } from "./CardEditor.tsx";
import { Builder } from "./Builder.tsx";
import { Cast } from "./Cast.tsx";
import { Look } from "./Look.tsx";
import { Publish } from "./Publish.tsx";
import { Reader } from "./Reader.tsx";
import { StoryMap } from "./StoryMap.tsx";
import { StudioContext, type Drawing, type Region, type Selection, type Studio } from "./studio.ts";
import { Commit, Icon, Modal, useToast } from "./ui.tsx";
import { useChapter } from "./useChapter.ts";
import { Workshop } from "./Workshop.tsx";

const VIEWS: [View, string, string][] = [["map", "Story", "book-2"], ["cast", "Cast", "users"], ["refs", "Look", "palette"], ["workshop", "Chapter", "layout-list"], ["read", "Read", "device-mobile"]];
const SAVE = { saved: ["check", "Saved"], saving: ["refresh", "Saving…"], unsaved: ["refresh", "Saving…"], error: ["x", "Not saved. Trying again…"], conflict: ["x", "Not saved"] };

export function Project({ id }: { id: string }) {
  const path = `/projects/${id}`, { show: toast, node: toastNode } = useToast();
  const [snap, setSnap] = useState<Snapshot | null>(null), [failed, setFailed] = useState(""), [view, setView] = useState<View>("map");
  const [chapterId, setChapterId] = useState<string | null>(null), [drawing, setDrawing] = useState<Drawing>({ jobs: [], takes: [] });
  const [selection, setSelection] = useState<Selection>(null), [region, setRegion] = useState<Region | null>(null), [cardId, selectCard] = useState<string | null>(null);
  const [extra, setExtra] = useState<ContextItem[]>([]), [editing, setEditing] = useState<Parameters<Studio["editCard"]>[0] | null>(null);
  const [building, build] = useState<string | null>(null), [sharing, setSharing] = useState(false), [parts, setParts] = useState(false);
  const chapter = useChapter(id, chapterId), first = useRef(true), known = useRef(new Set<string>());

  const refresh = useCallback(async () => {
    const s = await api<Snapshot>("GET", path);
    known.current = new Set(s.assets.map(a => a.id));
    setSnap(s);
    if (first.current) { first.current = false; setView(s.project.view); setChapterId(s.project.chapterId ?? s.chapters[0]?.id ?? null); }
  }, [path]);
  const refreshDrawing = useCallback(async () => {
    const d = await api<Drawing>("GET", path + "/drawing");
    // A new take is a new file. Learn about the file first, or its frame stays grey until the next refresh.
    if (!first.current && d.takes.some(t => t.assetId && !known.current.has(t.assetId))) await refresh();
    setDrawing(d);
  }, [path, refresh]);
  const open = useCallback(() => { Promise.all([refresh(), refreshDrawing()]).then(() => setFailed(""), e => setFailed((e as Error).message)); }, [refresh, refreshDrawing]);
  useEffect(() => { const t = setTimeout(open); return () => clearTimeout(t); }, [open]);
  const running = drawing.jobs.some(j => j.status === "queued" || j.status === "running");
  useEffect(() => { if (!running) return; const t = setInterval(() => void refreshDrawing().catch(() => {}), 700); return () => clearInterval(t); }, [running, refreshDrawing]);

  // A finished drawing goes straight into its empty frame, unapproved. Only drawings watched from here, once each, so undo stays undone.
  const watched = useRef(new Set<string>()), { doc: open_, commit, id: at } = chapter;
  useEffect(() => {
    for (const j of drawing.jobs) {
      if (["queued", "running"].includes(j.status)) { watched.current.add(j.id); continue; }
      if (!open_ || j.chapterId !== at || !watched.current.has(j.id)) continue;
      watched.current.delete(j.id);
      const made = drawing.takes.filter(t => t.jobId === j.id && t.source === "simulated" && t.assetId), take = made.find(t => t.review?.checks.every(c => c.ok)) ?? made[0], f = findPanel(open_, j.panelId);
      if (take && f && !f.panel.locked && !f.panel.approved && (!f.panel.takeId && !f.panel.assetId || j.request.parentTakeId && j.request.parentTakeId === f.panel.takeId)) commit(d => mapPanel(d, j.panelId, p => ({ ...p, assetId: take.assetId, takeId: take.id, approved: false, breakout: null })));
    }
  }, [drawing, open_, at, commit]);

  const act = useCallback(async <T,>(work: () => Promise<T>) => {
    try { const result = await work(); await refresh(); return result; } catch (e) { toast((e as Error).message, { bad: true }); return undefined; }
  }, [refresh, toast]);
  const go = useCallback((v: View) => { setView(v); setRegion(null); void api("PATCH", path, { view: v }).catch(() => {}); }, [path]);
  const { flush } = chapter;
  const openChapter = useCallback(async (next: string) => {
    if (!await flush()) { toast("This chapter has unsaved changes. Sort that out before switching.", { bad: true }); return; }
    setSelection(null); setRegion(null); setChapterId(next);
    void api("PATCH", path, { chapterId: next }).then(refresh).catch(() => {});
  }, [flush, path, refresh, toast]);
  const select = useCallback((s: Selection) => { setSelection(s); setRegion(null); }, []);
  const addArtwork = useCallback(async (files: File[]) => {
    const done: Asset[] = [];
    for (const file of files) try { done.push(await upload<Asset>(id, file)); } catch (e) { toast((e as Error).message, { bad: true }); }
    if (done.length) await refresh();
    return done;
  }, [id, refresh, toast]);

  // A stale selection (after undo or delete) simply stops counting.
  const doc = chapter.doc;
  const selected = useMemo(() => !selection || !doc ? null : doc.sequences.some(s => s.id === selection.id || s.panels.some(p => p.id === selection.id) || s.letters.some(l => l.id === selection.id)) ? selection : null, [selection, doc]);

  if (!snap) return <div className="room center">{failed ? <div className="notice" role="alert">{failed}<span className="bar"><button className="btn sm" onClick={open}>Try again</button><Link className="btn sm" href="/">Home</Link></span></div> : <p className="c2" role="status">Opening the project…</p>}</div>;
  const studio: Studio = { ...snap, chapter, drawing, refreshDrawing, refresh, act, toast, view, go, openChapter, selection: selected, select, region: selected?.type === "panel" && findPanel(doc!, selected.id) ? region : null, setRegion,
    cardId, selectCard, editCard: setEditing, extra, setExtra, path, addArtwork, build, share: () => setSharing(true) };
  const [icon, label] = SAVE[chapter.save];
  return <StudioContext value={studio}><div className={"room project" + (view === "workshop" || view === "read" ? " plain" : "")}>
    <header className="top"><h1 className="sr">{snap.project.title}</h1>
      <div className="g3"><Link href="/" className="btn q" aria-label="Home" onClick={() => void flush()}><Icon name="arrow-left" /><span className="home-word">Home</span></Link>
      <Commit label="Project title" className="title" value={snap.project.title} maxLength={200} onSave={t => void act(() => api("PATCH", path, { title: t }))} />
        <span className={"save " + chapter.save} role="status"><Icon name={icon} size={14} />{label}</span></div>
      <nav className="seg views" aria-label="Project">{VIEWS.map(([key, name, i]) => <button key={key} aria-current={view === key ? "page" : undefined} aria-pressed={view === key} onClick={() => go(key)}><Icon name={i} />{name}</button>)}</nav>
      <div className="top-end">{snap.engine.some(p => p.simulated) && <button className="sim" aria-label="Simulated AI" onClick={() => setParts(true)}><Icon name="flask" size={14} /><span className="sim-word">Simulated AI</span></button>}
        <button className="btn p" aria-label="Share" onClick={() => setSharing(true)}><Icon name="share-2" /><span className="share-word">Share</span></button></div>
    </header>
    {snap.project.status !== "active" && <div className="notice" role="status">This project is {snap.project.status === "archived" ? "archived" : "in Trash"}.<button className="btn sm" onClick={() => void act(() => api("PATCH", path, { status: "active" }))}>Move back to projects</button></div>}
    {chapter.save === "conflict" && <div className="notice" role="alert">This chapter was changed in another window, so your latest edits here were not saved.
      <button className="btn sm" onClick={() => void chapter.reload()}>Load the newer copy</button></div>}
    {view === "map" && <StoryMap />}{view === "cast" && <Cast />}{view === "refs" && <Look />}{view === "workshop" && <Workshop />}{view === "read" && <Reader />}
    {editing && <CardEditor key={"id" in editing ? editing.id : "new"} start={editing} onClose={() => setEditing(null)} />}
    {building && snap.cards.some(c => c.id === building) && <Builder key={building} card={snap.cards.find(c => c.id === building)!} onClose={() => build(null)} />}
    {sharing && <Publish onClose={() => setSharing(false)} />}
    {parts && <Modal title="What’s simulated today" onClose={() => setParts(false)}><p className="c2">No AI service is connected and nothing here costs money. These parts stand in for the real ones, and each can be replaced on its own.</p>
      <ul className="link-list">{snap.engine.concat([{ id: snap.partner.id, name: "Creative partner", does: "Answers from prepared material", simulated: !!snap.partner.simulated || snap.partner.offline }]).map(p => <li key={p.name}><span><strong>{p.name}</strong><span className="c2 t12 block">{p.does}</span></span>{p.simulated ? <span className="sim">Simulated</span> : <span className="tag canon">Working</span>}</li>)}</ul></Modal>}
    <nav className="dock" aria-label="Project sections">{VIEWS.map(([key, name, i]) => <button key={key} aria-current={view === key ? "page" : undefined} onClick={() => go(key)}><Icon name={i} size={20} />{name}</button>)}</nav>
    {toastNode}
  </div></StudioContext>;
}
