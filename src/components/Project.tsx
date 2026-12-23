"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { findPanel } from "../domain/strip.ts";
import type { Asset, ContextItem, Snapshot, View } from "../domain/types.ts";
import { api, upload } from "./client.ts";
import { CardEditor } from "./CardEditor.tsx";
import { Reader } from "./Reader.tsx";
import { PlanStep } from "./PlanStep.tsx";
import { References } from "./References.tsx";
import { StoryMap } from "./StoryMap.tsx";
import { StudioContext, type Drawing, type Region, type Selection, type Studio } from "./studio.ts";
import { Commit, Icon, useToast } from "./ui.tsx";
import { useChapter } from "./useChapter.ts";
import { Workshop } from "./Workshop.tsx";

const VIEWS: [View, string, string][] = [["map", "Story Map", "map-2"], ["refs", "References", "users"], ["workshop", "Workshop", "layout-list"], ["read", "Read", "device-mobile"]];
const SAVE = { saved: ["check", "Saved"], saving: ["refresh", "Saving…"], unsaved: ["refresh", "Saving…"], error: ["x", "Not saved. Trying again…"], conflict: ["x", "Not saved"] };

export function Project({ id }: { id: string }) {
  const path = `/projects/${id}`, { show: toast, node: toastNode } = useToast();
  const [snap, setSnap] = useState<Snapshot | null>(null), [failed, setFailed] = useState(""), [view, setView] = useState<View>("map");
  const [chapterId, setChapterId] = useState<string | null>(null), [drawing, setDrawing] = useState<Drawing>({ jobs: [], takes: [] });
  const [selection, setSelection] = useState<Selection>(null), [region, setRegion] = useState<Region | null>(null), [cardId, selectCard] = useState<string | null>(null);
  const [extra, setExtra] = useState<ContextItem[]>([]), [editing, setEditing] = useState<Parameters<Studio["editCard"]>[0] | null>(null);
  const chapter = useChapter(id, chapterId), first = useRef(true);

  const refresh = useCallback(async () => {
    const s = await api<Snapshot>("GET", path);
    setSnap(s);
    if (first.current) { first.current = false; setView(s.project.view); setChapterId(s.project.chapterId ?? s.chapters[0]?.id ?? null); }
  }, [path]);
  const refreshDrawing = useCallback(async () => setDrawing(await api<Drawing>("GET", path + "/drawing")), [path]);
  const open = useCallback(() => { Promise.all([refresh(), refreshDrawing()]).then(() => setFailed(""), e => setFailed((e as Error).message)); }, [refresh, refreshDrawing]);
  useEffect(() => { const t = setTimeout(open); return () => clearTimeout(t); }, [open]);
  const running = drawing.jobs.some(j => j.status === "queued" || j.status === "running");
  useEffect(() => { if (!running) return; const t = setInterval(() => void refreshDrawing().catch(() => {}), 700); return () => clearInterval(t); }, [running, refreshDrawing]);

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
    cardId, selectCard, editCard: setEditing, extra, setExtra, path, addArtwork };
  const [icon, label] = SAVE[chapter.save];
  // A story started from an idea is planned first. The rooms open once the board has been built.
  const planning = snap.project.plan && !snap.project.plan.done ? snap.project.plan : null;
  return <StudioContext value={studio}><div className="room project">
    <header className="top"><h1 className="sr">{snap.project.title}</h1>
      <Link href="/" className="btn q" onClick={() => void flush()}><Icon name="arrow-left" />Home</Link>
      <Commit label="Project title" className="title" value={snap.project.title} maxLength={200} onSave={t => void act(() => api("PATCH", path, { title: t }))} />
      {planning ? <ol className="seg steps" aria-label="Steps">{["Idea", "Plan", "Story", "Panels", "Read"].map((name, i) => <li key={name} className={i < 1 ? "done" : i === 1 ? "on" : ""} aria-current={i === 1 ? "step" : undefined}>{i < 1 && <Icon name="check" size={12} />}{name}</li>)}</ol>
      : <nav className="seg views" aria-label="Project">{VIEWS.map(([key, name, i]) => <button key={key} aria-current={view === key ? "page" : undefined} aria-pressed={view === key} onClick={() => go(key)}><Icon name={i} />{name}</button>)}</nav>}
      <span className={"save " + chapter.save} role="status"><Icon name={icon} size={14} />{label}</span>
    </header>
    {snap.project.status !== "active" && <div className="notice" role="status">This project is {snap.project.status === "archived" ? "archived" : "in Trash"}.<button className="btn sm" onClick={() => void act(() => api("PATCH", path, { status: "active" }))}>Move back to projects</button></div>}
    {chapter.save === "conflict" && <div className="notice" role="alert">This chapter was changed in another window, so your latest edits here were not saved.
      <button className="btn sm" onClick={() => void chapter.reload()}>Load the newer copy</button></div>}
    {planning ? <PlanStep path={path} plan={planning} refresh={refresh} toast={toast} /> : <>{view === "map" && <StoryMap />}{view === "refs" && <References />}{view === "workshop" && <Workshop />}{view === "read" && <Reader />}</>}
    {editing && <CardEditor key={"id" in editing ? editing.id : "new"} start={editing} onClose={() => setEditing(null)} />}
    {toastNode}
  </div></StudioContext>;
}
