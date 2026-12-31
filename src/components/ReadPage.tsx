"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { layoutStrip, STRIP_WIDTH, type Panel, type Strip } from "../domain/strip.ts";
import type { Asset, Series } from "../domain/types.ts";
import { api, assetUrl, when } from "./client.ts";
import { StripView } from "./StripView.tsx";
import { Icon } from "./ui.tsx";

type Shelf = { title: string; series: Series; coverId: string | null; chapters: { id: string; number: number; title: string; note: string; at: number }[] };
type Page = { title: string; doc: Strip; assets: Asset[]; published?: boolean };
const place = (project: string, chapter: string) => `read:${project}:${chapter}`;
/** Where someone stopped is kept in their own browser and nowhere else. */
const recall = (key: string) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
const remember = (key: string, v: number) => { try { localStorage.setItem(key, String(v)); } catch { /* Reading still works without it. */ } };

/** The strip, with every picture able to open on its own. Nothing about the page itself changes. */
export function Expandable({ strip, assets, scale, onTap }: { strip: Strip; assets: Asset[]; scale: number; onTap?: () => void }) {
  const [open, setOpen] = useState<Panel | null>(null), tap = useRef(0);
  return <><StripView strip={strip} assets={assets} scale={scale} slots={{ panel: (p, i, _q, picture) => <>{picture}{p.assetId && <button className="tap" aria-label={`Open picture ${i + 1}${p.alt ? `: ${p.alt}` : ""}`} onClick={e => {
      // One tap shows the controls when there are some. Two taps, or a key press, opens the picture.
      if (!onTap || e.detail === 0) { setOpen(p); return; }
      if (tap.current) { clearTimeout(tap.current); tap.current = 0; setOpen(p); } else tap.current = window.setTimeout(() => { tap.current = 0; onTap(); }, 230); }} />}</> }} />
    {open && <Zoom panel={open} onClose={() => setOpen(null)} />}</>;
}
function Zoom({ panel, onClose }: { panel: Panel; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), img = useRef<HTMLImageElement>(null), at = useRef({ z: 1, x: 0, y: 0 }), points = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const put = (z: number, x: number, y: number) => { const zoom = Math.min(6, Math.max(1, z)), el = img.current!, maxX = el.clientWidth * (zoom - 1) / 2, maxY = el.clientHeight * (zoom - 1) / 2; at.current = { z: zoom, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) }; el.style.transform = `translate(${at.current.x}px,${at.current.y}px) scale(${zoom})`; el.dataset.zoom = zoom.toFixed(2); };
  /** Zoom around a point, so that what's under the fingers stays there. */
  const around = (z: number, cx: number, cy: number) => { const zoom = Math.min(6, Math.max(1, z)), { z: old, x, y } = at.current, dx = cx - innerWidth / 2, dy = cy - innerHeight / 2; put(zoom, dx - (dx - x) * zoom / old, dy - (dy - y) * zoom / old); };
  function move(e: React.PointerEvent) {
    const all = points.current, old = all.get(e.pointerId); if (!old) return;
    const before = [...all.values()], next = { x: e.clientX, y: e.clientY }; all.set(e.pointerId, next); const after = [...all.values()];
    if (after.length === 1) { if (at.current.z > 1) put(at.current.z, at.current.x + next.x - old.x, at.current.y + next.y - old.y); return; }
    const gap = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1; around(at.current.z * gap(after) / gap(before), (after[0].x + after[1].x) / 2, (after[0].y + after[1].y) / 2);
  }
  const up = (e: React.PointerEvent) => { points.current.delete(e.pointerId); };
  return <dialog ref={ref} className="zoom" aria-label="Picture" onCancel={e => { e.preventDefault(); onClose(); }} onKeyDown={e => { e.stopPropagation(); if (e.key === "+" || e.key === "=") put(at.current.z * 1.3, at.current.x, at.current.y); if (e.key === "-") put(at.current.z / 1.3, at.current.x, at.current.y); }}>
    <button className="btn ic lg" aria-label="Close" onClick={onClose}><Icon name="x" /></button>
    <div onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={e => around(at.current.z * Math.exp(-e.deltaY / 300), e.clientX, e.clientY)} onDoubleClick={e => around(at.current.z > 1 ? 1 : 2.5, e.clientX, e.clientY)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={assetUrl(panel.assetId!)} alt={panel.alt} draggable={false} /></div><p>Pinch or scroll to zoom</p></dialog>;
}

/** What readers get: no studio around it. A draft opens here only for the creator, and says so. */
export function ReadPage({ id }: { id: string }) {
  const [shelf, setShelf] = useState<Shelf | null>(null), [page, setPage] = useState<Page | null>(null), [error, setError] = useState(""), [where, setWhere] = useState<{ draft?: string; chapter?: string } | null>(null);
  const read = useCallback(() => { const q = new URLSearchParams(location.search); setWhere({ draft: q.get("draft") ?? undefined, chapter: q.get("chapter") ?? undefined }); }, []);
  useEffect(() => { const t = setTimeout(read); addEventListener("popstate", read); return () => { clearTimeout(t); removeEventListener("popstate", read); }; }, [read]);
  const show = (chapter?: string) => { history.pushState(null, "", chapter ? `?chapter=${chapter}` : location.pathname); setPage(null); setWhere({ chapter }); };
  const draft = where?.draft, chapter = where?.chapter;
  useEffect(() => {
    if (!where) return; let on = true;
    Promise.all([api<Shelf>("GET", `/shelf/${id}`), draft ? api<Page>("GET", `/shelf/${id}/${draft}/draft`) : chapter ? api<Page>("GET", `/shelf/${id}/${chapter}`) : null]).then(([a, b]) => { if (on) { setShelf(a); setPage(b); setError(""); } }, e => { if (on) setError((e as Error).message); });
    return () => { on = false; };
  }, [id, where, draft, chapter]);
  if (error) return <div className="room center"><div className="notice" role="alert">{error}<Link className="btn sm" href={`/p/${id}`}>Back to the studio</Link></div></div>;
  if (!shelf || ((draft || chapter) && !page)) return <div className="room center plain"><p className="c2" role="status">Opening…</p></div>;
  if (page) { const i = shelf.chapters.findIndex(c => c.id === chapter), next = draft ? undefined : shelf.chapters[i + 1]; return <Chapter key={draft ?? chapter} page={page} keep={place(id, draft ? `draft-${draft}` : chapter!)} draft={!!draft} projectId={id} next={next} onNext={() => show(next!.id)} onSeries={draft ? undefined : () => show()} />; }
  const last = shelf.chapters.findLast(c => recall(place(id, c.id)) > .01);
  return <main className="reading plain"><div className="series"><div className="series-top">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {shelf.coverId ? <img src={assetUrl(shelf.coverId)} alt="" /> : <span className="no-face" />}<div className="stack"><h1 className="t28 w6">{shelf.title}</h1><p className="c2">{shelf.series.logline}</p><span className="c3 t12">{[shelf.series.genre, shelf.series.audience].filter(Boolean).join(", ")}</span></div></div>
    {shelf.chapters.length ? <><button className="btn p lg" onClick={() => show((last ?? shelf.chapters[0]).id)}>{last ? `Keep reading: ${last.title}` : "Start reading"}</button><ul className="chapters">{shelf.chapters.map(c => <li key={c.id}><button className="row" onClick={() => show(c.id)}><span className="c3">{c.number}</span><span className="grow"><strong>{c.title}</strong>{c.note && <span className="c2 t12 block">{c.note}</span>}</span><span className="c3 t12">{when(c.at)}</span></button></li>)}</ul></> : <p className="c2">Nothing is published yet.</p>}
    <p className="c3 t12"><span className="sim">Simulated</span> Only this computer can open this page. <Link href={`/p/${id}`} style={{ textDecoration: "underline" }}>Back to the studio</Link></p></div></main>;
}
function Chapter({ page, keep, draft, projectId, next, onNext, onSeries }: { page: Page; keep: string; draft: boolean; projectId: string; next?: { title: string }; onNext: () => void; onSeries?: () => void }) {
  const box = useRef<HTMLElement>(null), [width, setWidth] = useState(0), [calm, setCalm] = useState(false), [at, setAt] = useState(0), last = useRef(0), placed = useRef(false), scale = Math.min(width, STRIP_WIDTH) / STRIP_WIDTH;
  const height = useMemo(() => layoutStrip(page.doc).height, [page]);
  useEffect(() => { const el = box.current!, watch = new ResizeObserver(() => setWidth(el.clientWidth)); watch.observe(el); return () => watch.disconnect(); }, []);
  useEffect(() => { const el = box.current; if (!el || !scale || placed.current) return; placed.current = true; const from = recall(keep); if (from > .01 && from < .97) el.scrollTop = from * height * scale; last.current = el.scrollTop; }, [scale, keep, height]);
  function scrolled() { const el = box.current!, y = el.scrollTop, now = Math.min(1, y / Math.max(1, height * scale - el.clientHeight)); setAt(now); remember(keep, y / (height * scale)); if (Math.abs(y - last.current) > 24) { setCalm(y > last.current && now < 1); last.current = y; } }
  return <main ref={box} className={"reading plain" + (calm ? " calm" : "")} aria-label={page.title} tabIndex={0} onScroll={scrolled}>
    <div className="read-line" style={{ width: `${at * 100}%` }} aria-hidden="true" />
    <header className="read-top">{onSeries ? <button className="btn q" onClick={onSeries}><Icon name="arrow-left" />Series</button> : <Link className="btn q" href={`/p/${projectId}`}><Icon name="arrow-left" />Studio</Link>}<h1 className="t14 w6 cut grow">{page.title}</h1>{draft && <span className="tag dash">Private draft</span>}</header>
    {scale > 0 && <Expandable strip={page.doc} assets={page.assets} scale={scale} onTap={() => setCalm(x => !x)} />}
    <div className="read-end"><p>End of {page.title}</p>{next ? <button className="btn p lg" onClick={onNext}>Next: {next.title}</button> : <p className="c3 t12">{draft ? "This is your draft. Nobody else can see it." : "That’s everything so far."}</p>}</div>
    <footer className="read-foot"><span className="c2 t12 grow">{Math.round(at * 100)}%</span><button className="btn sm" onClick={() => { box.current!.scrollTop = 0; }}><Icon name="arrow-up" />From the top</button>{next && <button className="btn sm" onClick={onNext}>Next chapter</button>}</footer></main>;
}
