"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { clamp, duplicatePanel, findPanel, layoutSequence, mapLetter, mapPanel, mapSequence, movePanel, newLetter, newPanel, newSequence, removePanel, reorderPanel,
  setBeside, STRIP_WIDTH, uid, type Letter, type LetterKind, type Panel, type Sequence, type Strip } from "../domain/strip.ts";
import type { Asset, ChapterVersion, Take } from "../domain/types.ts";
import { api, when } from "./client.ts";
import type { Note } from "../domain/direction.ts";
import { arrange, TEMPLATES, templatePanels, type Template } from "../domain/templates.ts";
import { ChapterMap } from "./ChapterMap.tsx";
import { Draw } from "./Draw.tsx";
import { ExportDialog } from "./ExportDialog.tsx";
import { Inspector } from "./Inspector.tsx";
import { Partner } from "./Partner.tsx";
import { letterBounds } from "./paint.ts";
import { StripView } from "./StripView.tsx";
import { useStudio } from "./studio.ts";
import { Commit, Icon, Menu, Modal, pickFiles, usePhone, type MenuItem } from "./ui.tsx";

type Tool = "select" | "pan" | "mark" | "crop";
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !(t instanceof HTMLInputElement && t.type === "checkbox"));

export function Workshop() {
  const s = useStudio(), phone = usePhone(), { chapter } = s, doc = chapter.doc, { commit } = chapter;
  const [tool, setTool] = useState<Tool>("select"), [scale, setScale] = useState(.55), [tab, setTab] = useState<"partner" | "edit" | "draw">("partner");
  const [writing, setWriting] = useState<string | null>(null), [preview, setPreview] = useState<Take | null>(null), [dialog, setDialog] = useState<"versions" | "export" | "layouts" | "notes" | null>(null);
  const [side, setSide] = useState(false), [renaming, setRenaming] = useState(false);
  const stage = useRef<HTMLDivElement>(null), lastSeen = useRef<string | null>(null);
  const picked = s.selection?.type === "panel" && doc ? findPanel(doc, s.selection.id) : null;
  const letter = s.selection?.type === "letter" ? doc?.sequences.flatMap(q => q.letters).find(l => l.id === s.selection!.id) ?? null : null;
  const seq = doc?.sequences.find(q => q.id === s.selection?.id || q.panels.some(p => p.id === s.selection?.id) || q.letters.some(l => l.id === s.selection?.id)) ?? null;
  const peek = preview && picked?.panel.id === preview.panelId ? preview : null;

  const reveal = useCallback((id: string) => requestAnimationFrame(() => stage.current?.querySelector(`[data-item="${id}"],[data-sequence="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" })), []);
  // On a phone the open sheet covers half the strip, so bring what’s selected back above it.
  const chosen = s.selection?.id;
  useEffect(() => { if (side && chosen) reveal(chosen); }, [side, chosen, reveal]);
  const choose = (type: "panel" | "sequence" | "letter", id: string, show = false) => { s.select({ type, id }); setPreview(null); if (tool === "crop" || tool === "mark") setTool("select"); if (show) reveal(id); };

  // Come back to the same place after reading.
  useEffect(() => { if (doc && s.selection && lastSeen.current === null) { lastSeen.current = s.selection.id; const id = s.selection.id; requestAnimationFrame(() => stage.current?.querySelector(`[data-item="${id}"],[data-sequence="${id}"]`)?.scrollIntoView({ block: "start" })); } }, [doc, s.selection]);

  const zoom = useCallback((to: (z: number) => number) => {
    const box = stage.current;
    setScale(old => { const next = clamp(to(old), .1, 2); if (box) { const mid = box.scrollTop + box.clientHeight / 2; requestAnimationFrame(() => { box.scrollTop = mid * next / old - box.clientHeight / 2; }); } return next; });
  }, []);
  const ready = !!doc;
  // Open at a size where the whole width of the strip is visible.
  useEffect(() => {
    const w = stage.current?.clientWidth;
    if (!ready || !w) return;
    const t = setTimeout(() => setScale(phone ? w / STRIP_WIDTH : clamp((w - (w < 600 ? 32 : 260)) / STRIP_WIDTH, .2, .7)));
    return () => clearTimeout(t);
  }, [ready, phone]);
  useEffect(() => {
    const box = stage.current;
    if (!box) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(z => z * Math.exp(-e.deltaY / 400)); };
    box.addEventListener("wheel", wheel, { passive: false });
    // Two fingers zoom the strip, not the whole page.
    let apart = 0;
    const pinch = (e: TouchEvent) => { if (e.touches.length !== 2) { apart = 0; return; } if (e.cancelable) e.preventDefault(); const [a, b] = e.touches, now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (apart && now) { const by = now / apart; zoom(z => z * by); } apart = now; }, lift = () => { apart = 0; };
    box.addEventListener("touchmove", pinch, { passive: false }); box.addEventListener("touchend", lift);
    return () => { box.removeEventListener("wheel", wheel); box.removeEventListener("touchmove", pinch); box.removeEventListener("touchend", lift); };
  }, [zoom, ready]);

  function addPanels(make: Panel[]) {
    let target = "";
    commit(d => {
      const at = seq?.id ?? d.sequences.at(-1)?.id;
      if (!at) { const q = newSequence({ title: "Sequence 1", panels: make.map((p, i) => i ? p : { ...p, gap: 0 }) }); target = q.id; return { ...d, sequences: [q] }; }
      return mapSequence(d, at, q => { const i = picked ? picked.index + 1 : q.panels.length, panels = q.panels.slice(); panels.splice(i, 0, ...make.map((p, n) => i + n ? p : { ...p, gap: 0 })); return { ...q, panels }; });
    });
    void target;
    choose("panel", make.at(-1)!.id, true);
  }
  async function place(assets: Asset[], into?: Panel) {
    if (!assets.length) return;
    const make: Panel[] = [];
    for (const [i, a] of assets.entries()) {
      const panel = into && i === 0 ? into : newPanel({ h: Math.round(STRIP_WIDTH * a.height / a.width), alt: a.name.replace(/\.\w+$/, "") });
      const take = await s.act(() => api<Take>("POST", s.path + "/takes", { panelId: panel.id, assetId: a.id }));
      if (!take) return;
      const put = (p: Panel): Panel => ({ ...p, assetId: a.id, takeId: take.id, approved: false, breakout: null, crop: { zoom: 1, x: .5, y: .5 } });
      if (into && i === 0) commit(d => mapPanel(d, into.id, put)); else make.push(put(panel));
    }
    if (make.length) addPanels(make);
    await s.refreshDrawing();
  }
  const importInto = async (panel?: Panel) => place(await s.addArtwork(await pickFiles(!panel)), panel);
  function addLetter(kind: LetterKind) {
    const q = seq ?? doc?.sequences.at(-1);
    if (!q) { s.toast("Add a picture first, then its lettering."); return; }
    const p = picked?.panel ?? q.panels.find(x => x.id === letter?.panelId) ?? q.panels.at(-1);
    const l = newLetter({ kind, panelId: p?.id ?? null, x: p ? Math.max(0, Math.min(60, p.w - 340)) : 80 });
    commit(d => mapSequence(d, q.id, x => ({ ...x, letters: [...x.letters, l] })));
    choose("letter", l.id, true); setWriting(l.id); setTab("edit");
  }
  function addSequence() {
    const q = newSequence({ title: `Sequence ${(doc?.sequences.length ?? 0) + 1}` });
    commit(d => ({ ...d, sequences: [...d.sequences, q] })); choose("sequence", q.id, true); setTab("edit");
  }
  const remove = useCallback(() => {
    const pick = s.selection;
    if (!pick || !doc) return;
    if (pick.type === "panel" && findPanel(doc, pick.id)?.panel.locked) { s.toast("This picture is locked. Unlock it to delete it."); return; }
    commit(d => pick.type === "panel" ? removePanel(d, pick.id) : pick.type === "sequence" ? { ...d, sequences: d.sequences.filter(q => q.id !== pick.id) }
      : { ...d, sequences: d.sequences.map(q => ({ ...q, letters: q.letters.filter(l => l.id !== pick.id) })) });
    s.select(null); s.toast("Deleted.", { undo: chapter.undo });
  }, [s, doc, commit, chapter]);
  const duplicate = useCallback(() => {
    if (!doc || !s.selection) return;
    const { type, id } = s.selection;
    if (type === "panel") { const r = duplicatePanel(doc, id); commit(() => r.strip); s.select({ type, id: r.id }); }
    if (type === "letter") { const copy = uid(); commit(d => ({ ...d, sequences: d.sequences.map(q => { const l = q.letters.find(x => x.id === id); return l ? { ...q, letters: [...q.letters, { ...l, id: copy, x: l.x + 30, y: l.y + 30 }] } : q; }) })); s.select({ type, id: copy }); }
  }, [doc, s, commit]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || document.querySelector("dialog[open]")) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), pick = s.selection, arrows: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
      if (mod && key === "z") { if (e.shiftKey) chapter.redo(); else chapter.undo(); }
      else if (mod && key === "y") chapter.redo();
      else if (mod && key === "d") duplicate();
      else if (mod && (key === "=" || key === "+")) zoom(z => z * 1.2);
      else if (mod && key === "-") zoom(z => z / 1.2);
      else if (mod) return;
      else if ((key === "delete" || key === "backspace") && pick) remove();
      else if (key === "escape") { if (tool !== "select") { setTool("select"); s.setRegion(null); } else s.select(null); }
      else if (key === "v") setTool("select"); else if (key === "h") setTool("pan");
      else if (key === "r") s.go("read");
      else if (arrows[key] && pick && pick.type !== "sequence") {
        const [dx, dy] = arrows[key].map(n => n * (e.shiftKey ? 20 : 2));
        if (pick.type === "letter") commit(d => mapLetter(d, pick.id, l => ({ ...l, x: l.x + dx, y: l.y + dy })), "nudge" + pick.id);
        else if (!picked?.panel.locked) commit(d => movePanel(d, pick.id, dx, dy), "nudge" + pick.id);
      } else return;
      e.preventDefault();
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  });

  /** Follow one pointer until it lifts. Every step is computed from where it started. */
  function drag(e: React.PointerEvent, move: (dx: number, dy: number, base: Strip) => Strip, done?: () => void) {
    if (e.button !== 0 || !doc) return;
    e.preventDefault(); e.stopPropagation();
    const base = doc, x = e.clientX, y = e.clientY, tag = "drag" + uid();
    let started = false;
    const go = (ev: PointerEvent) => { const dx = ev.clientX - x, dy = ev.clientY - y; if (!started && Math.hypot(dx, dy) < 4) return; started = true; commit(() => move(dx / scale, dy / scale, base), tag); };
    const stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); done?.(); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  }
  function panStart(e: React.PointerEvent) {
    if (tool !== "pan" && e.button !== 1) return;
    e.preventDefault(); e.stopPropagation();
    const box = stage.current!, { scrollLeft, scrollTop } = box, x = e.clientX, y = e.clientY;
    const go = (ev: PointerEvent) => { box.scrollLeft = scrollLeft - ev.clientX + x; box.scrollTop = scrollTop - ev.clientY + y; };
    const stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop);
  }
  function markStart(e: React.PointerEvent<HTMLElement>, p: Panel) {
    e.preventDefault(); e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect(), at = (ev: { clientX: number; clientY: number }) => [clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)];
    if (s.selection?.id !== p.id) s.select({ type: "panel", id: p.id });
    const [x0, y0] = at(e);
    const go = (ev: PointerEvent) => { const [x1, y1] = at(ev); s.setRegion({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.max(.02, Math.abs(x1 - x0)), h: Math.max(.02, Math.abs(y1 - y0)) }); };
    const stop = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", stop); setTool("select"); setTab("draw"); setSide(true); };
    addEventListener("pointermove", go); addEventListener("pointerup", stop);
  }
  const snap = (x: number, w: number) => { for (const to of [0, (STRIP_WIDTH - w) / 2, STRIP_WIDTH - w]) if (Math.abs(x - to) < 10) return to; return x; };

  function panelDown(e: React.PointerEvent<HTMLElement>, p: Panel) {
    if (tool === "pan" || e.button === 1) return;
    if (tool === "mark") { markStart(e, p); return; }
    if (tool === "crop" && picked?.panel.id === p.id) {
      const a = s.assets.find(x => x.id === p.assetId);
      if (!a) return;
      const k = Math.max(p.w / a.width, p.h / a.height) * p.crop.zoom, spareX = a.width * k - p.w, spareY = a.height * k - p.h;
      drag(e, (dx, dy, base) => mapPanel(base, p.id, o => ({ ...o, crop: { ...p.crop, x: spareX > 1 ? clamp(p.crop.x - dx / spareX, 0, 1) : .5, y: spareY > 1 ? clamp(p.crop.y - dy / spareY, 0, 1) : .5 } })));
      return;
    }
    // A finger that lands on a picture is usually scrolling. Tap to select, then drag.
    // On a phone the picture is as wide as the screen, so a finger on it always scrolls.
    if (e.pointerType === "touch" && (phone || picked?.panel.id !== p.id)) return;
    choose("panel", p.id);
    if (!p.locked) drag(e, (dx, dy, base) => movePanel(base, p.id, snap(p.x + dx, p.w) - p.x, dy)); else e.stopPropagation();
  }
  const resize = (p: Panel, side: "e" | "w" | "s" | "se") => (e: React.PointerEvent) => drag(e, (dx, dy, base) => mapPanel(base, p.id, o => {
    let { x, w, h } = p;
    if (side.includes("e")) { w = clamp(p.w + dx, 80, 1600); if (Math.abs(p.x + w - STRIP_WIDTH) < 10) w = STRIP_WIDTH - p.x; }
    if (side === "w") { x = clamp(p.x + dx, -800, p.x + p.w - 80); if (Math.abs(x) < 10) x = 0; w = p.w + p.x - x; }
    if (side.includes("s")) h = clamp(p.h + dy, 60, 8000);
    return { ...o, x: Math.round(x), w: Math.round(w), h: Math.round(h) };
  }));

  const slots = {
    panel: (p: Panel, i: number, q: Sequence, picture: React.ReactNode) => {
      const on = s.selection?.id === p.id, box = on ? layoutSequence(q).panels[p.id] : null, busy = s.drawing.jobs.some(j => j.panelId === p.id && (j.status === "queued" || j.status === "running"));
      const room = i > 0 && p.gap > 0;
      return <div data-item={p.id} className={`panel-hit tool-${tool}${on ? " on" : ""}${p.locked ? " locked" : ""}`} role="group" tabIndex={0} aria-label={`Picture ${i + 1}${p.brief ? `: ${p.brief}` : ""}${p.approved ? ", approved" : ""}`}
        onPointerDown={e => panelDown(e, p)} onClick={() => { if (!on && tool === "select") choose("panel", p.id); }} onFocus={e => { if (e.target === e.currentTarget && e.currentTarget.matches(":focus-visible") && !on) choose("panel", p.id); }}
        onDoubleClick={() => { if (tool === "select") setTab("edit"); }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); e.stopPropagation(); void s.addArtwork([...e.dataTransfer.files]).then(a => place(a, p)); }}>
        {picture}
        {busy && <div className="busy" role="status"><span>Drawing…</span></div>}
        <span className="flags">{p.approved && <span className="tag solid">Approved</span>}{p.locked && <span className="tag"><Icon name="lock" size={11} /></span>}{peek && on && <span className="tag solid">Previewing a take</span>}</span>
        {on && s.region && <div className="region" style={{ left: `${s.region.x * 100}%`, top: `${s.region.y * 100}%`, width: `${s.region.w * 100}%`, height: `${s.region.h * 100}%` }} />}
        {on && !p.locked && tool === "select" && <>{(["e", "w", "s", "se"] as const).map(side => <span key={side} className={"grip " + side} onPointerDown={resize(p, side)} />)}</>}
        {on && box && room && tool === "select" && <span className="spacer" style={{ top: -p.gap * scale, height: p.gap * scale }}><button aria-label={`Space above, ${p.gap}`} title="Drag to change the space above"
          onPointerDown={e => drag(e, (_, dy, base) => mapPanel(base, p.id, o => ({ ...o, gap: Math.round(Math.max(0, p.gap + dy)) })))}>{Math.round(p.gap)}</button></span>}
      </div>;
    },
    letter: (l: Letter, _: Sequence, ink: React.ReactNode) => {
      const on = s.selection?.id === l.id, b = letterBounds(l);
      return <div data-item={l.id} className={"letter-hit" + (on ? " on" : "")} role="group" tabIndex={0} aria-label={`Lettering: ${l.text || "empty"}`} style={{ width: b.boxW * scale, height: b.boxH * scale }}
        onPointerDown={e => { if (tool !== "select" || writing === l.id || (e.pointerType === "touch" && !on)) return; choose("letter", l.id); drag(e, (dx, dy, base) => mapLetter(base, l.id, o => ({ ...o, x: Math.round(l.x + dx), y: Math.round(l.y + dy) }))); }}
        onFocus={e => { if (e.target === e.currentTarget && e.currentTarget.matches(":focus-visible") && !on) choose("letter", l.id); }}
        onClick={() => { if (!on && tool === "select") choose("letter", l.id); }} onDoubleClick={() => { setWriting(l.id); setTab("edit"); setSide(false); }} onKeyDown={e => { if (e.key === "Enter" && !writing) { e.preventDefault(); setWriting(l.id); } }}>
        {writing !== l.id && ink}
        {writing === l.id && <textarea autoFocus aria-label="Lettering text" className={"write " + l.tone} style={{ fontSize: l.size * scale, textAlign: l.align, height: Math.max(b.boxH, l.size * 3) * scale }} value={l.text} maxLength={2000}
          onChange={e => commit(d => mapLetter(d, l.id, o => ({ ...o, text: e.target.value })), "write" + l.id)} onBlur={() => setWriting(null)} onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape") setWriting(null); }} onPointerDown={e => e.stopPropagation()} />}
        {on && writing !== l.id && <><span className="grip e" onPointerDown={e => drag(e, (dx, _dy, base) => mapLetter(base, l.id, o => ({ ...o, w: Math.round(clamp(l.w + dx, 60, 1000)) })))} />
          {l.tail && <span className="grip tail" style={{ left: l.tail.x * scale, top: l.tail.y * scale }} onPointerDown={e => { const t = l.tail!; drag(e, (dx, dy, base) => mapLetter(base, l.id, o => ({ ...o, tail: { x: Math.round(t.x + dx), y: Math.round(t.y + dy) } }))); }} />}</>}
      </div>;
    },
    sequence: (q: Sequence, _: unknown, n: number) => <button className={"seq-label" + (s.selection?.id === q.id ? " on" : "")} onPointerDown={e => e.stopPropagation()} onClick={() => { choose("sequence", q.id); setTab("edit"); }}>{n + 1}. {q.title}</button>,
  };

  const strip = doc && peek ? mapPanel(doc, peek.panelId, p => ({ ...p, assetId: peek.assetId, tone: peek.tone })) : doc;
  const current = s.chapters.find(c => c.id === chapter.id), P = picked?.panel;
  const approve = () => { commit(d => mapPanel(d, P!.id, p => ({ ...p, approved: !p.approved }))); if (P!.takeId) void api("PATCH", `${s.path}/takes/${P!.takeId}`, { status: P!.approved ? "new" : "accepted" }).then(s.refreshDrawing, () => {}); };
  const more: MenuItem[] = !P ? [] : [{ label: "Move up", icon: "arrow-up", disabled: !picked!.index, run: () => commit(d => reorderPanel(d, P.id, -1)) }, { label: "Move down", icon: "arrow-down", disabled: picked!.index === seq!.panels.length - 1, run: () => commit(d => reorderPanel(d, P.id, 1)) },
            { label: "Place beside the one above", icon: "columns-2", disabled: !picked!.index, run: () => commit(d => setBeside(d, P.id)) }, { label: "Arrange from here", icon: "layout-dashboard", run: () => setDialog("layouts") }, { label: "Duplicate", icon: "copy", run: duplicate },
            { label: P.locked ? "Unlock" : "Lock", icon: P.locked ? "lock-open" : "lock", run: () => commit(d => mapPanel(d, P.id, p => ({ ...p, locked: !p.locked }))) }, { label: "Delete", icon: "trash", danger: true, run: remove }];
  const pictures: MenuItem[] = [{ label: "Blank picture", icon: "plus", run: () => addPanels([newPanel()]) }, { label: "Import artwork", icon: "upload", run: () => void importInto() }, { label: "Choose a layout", icon: "layout-dashboard", run: () => setDialog("layouts") }], letters: MenuItem[] = [{ label: "Speech", icon: "message", run: () => addLetter("speech") }, { label: "Inner thought", icon: "message", run: () => addLetter("thought") }, { label: "Narration", icon: "typography", run: () => addLetter("narration") }, { label: "Sound effect", icon: "typography", run: () => addLetter("sfx") }];
  const history = <><button className="btn q ic" aria-label="Undo" disabled={!chapter.canUndo} onClick={chapter.undo}><Icon name="arrow-back-up" /></button><button className="btn q ic" aria-label="Redo" disabled={!chapter.canRedo} onClick={chapter.redo}><Icon name="arrow-forward-up" /></button></>;
  const show = (t: typeof tab) => { setTab(t); setSide(true); if (t !== "draw") setPreview(null); };
  const empty = doc?.sequences.some(q => q.panels.some(p => p.brief.trim() && !p.assetId && !p.takeId));
  return <div className={"workshop" + (phone && side ? " sheeted" : "")}>
    <aside className="gp left" aria-label="Chapter">
      <div className="chapter-pick">{renaming && current ? <Commit label="Chapter title" maxLength={200} value={current.title} onSave={t => void s.act(() => api("PATCH", `${s.path}/chapters/${current.id}`, { title: t }))} onDone={() => setRenaming(false)} />
        : <select className="inp grow" aria-label="Chapter" value={chapter.id ?? ""} onChange={e => void s.openChapter(e.target.value)}>{s.chapters.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>}
        {phone && history}<Menu label="Chapter options" items={[...(phone ? [{ label: "Check the pacing", icon: "bulb", disabled: !doc?.sequences.length, run: () => setDialog("notes") }, { label: "New sequence", icon: "plus", disabled: !doc, run: addSequence }, { label: "Fit to screen", icon: "zoom-scan", run: () => zoom(() => stage.current!.clientWidth / STRIP_WIDTH) }] : []),
          { label: "Rename chapter", icon: "pencil", run: () => setRenaming(true) },
          { label: "New chapter", icon: "plus", run: () => void s.act(async () => { const list = await api<typeof s.chapters>("POST", s.path + "/chapters", { title: `Chapter ${s.chapters.length + 1}` }); await s.openChapter(list.at(-1)!.id); }) },
          { label: "Move chapter up", icon: "arrow-up", disabled: s.chapters.findIndex(c => c.id === chapter.id) < 1, run: () => { const i = s.chapters.findIndex(c => c.id === chapter.id); void s.act(() => api("PATCH", `${s.path}/chapters/${chapter.id}`, { sort: ((s.chapters[i - 2]?.sort ?? s.chapters[i - 1].sort - 2) + s.chapters[i - 1].sort) / 2 })); } },
          { label: "Versions", icon: "history", run: () => setDialog("versions") }, { label: "Export", icon: "download", run: () => setDialog("export") },
          { label: "Delete chapter", icon: "trash", danger: true, disabled: s.chapters.length < 2, run: () => { const gone = chapter.id!; void s.act(async () => { const list = await api<typeof s.chapters>("DELETE", `${s.path}/chapters/${gone}`); await s.openChapter(list[0].id); }).then(() => s.toast("Chapter deleted.", { undo: () => void s.act(() => api("POST", `${s.path}/chapters/${gone}/undelete`)) })); } }]} /></div>
      <div className="list thin">{doc?.sequences.map((q, n) => <div key={q.id} className={"seq-row" + (seq?.id === q.id ? " open" : "")}>
        <button className="row" aria-current={s.selection?.id === q.id ? "true" : undefined} onClick={() => choose("sequence", q.id, true)}><span className="c3">{n + 1}</span><span className="cut grow">{q.title}</span>
          {s.cards.find(c => c.id === q.sceneId)?.needsReview ? <span className="tag warn">Check</span> : <span className="c3 t12" title="Approved pictures">{q.panels.filter(p => p.approved).length} of {q.panels.length}<span className="sr"> approved</span></span>}</button>
        {seq?.id === q.id && q.panels.map((p, i) => <button key={p.id} className="row sub-row" aria-current={s.selection?.id === p.id ? "true" : undefined} onClick={() => choose("panel", p.id, true)}><span className={"dot" + (p.approved ? " yes" : p.assetId || p.takeId ? " half" : "")} /><span className="cut">{p.brief || p.alt || `Picture ${i + 1}`}</span></button>)}
      </div>)}</div>
      <button className="btn sm" disabled={!doc?.sequences.length} onClick={() => setDialog("notes")}><Icon name="bulb" size={14} />Check the pacing</button>
      <button className="btn sm" disabled={!doc} onClick={addSequence}><Icon name="plus" size={14} />New sequence</button>
    </aside>

    <main className="gp stage dots" aria-label="Chapter strip">
      <div className="scroll thin" ref={stage} data-tool={tool} onPointerDownCapture={panStart} onPointerDown={e => { if (e.target instanceof HTMLElement && !e.target.closest("[data-item],button")) { s.select(null); setPreview(null); } }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void s.addArtwork([...e.dataTransfer.files]).then(a => place(a)); }}>
        {!doc && <p className="c2 pad" role="status">{chapter.error || "Opening the chapter…"}</p>}
        {strip && (strip.sequences.length ? <div className="strip-room"><StripView strip={strip} assets={s.assets} scale={scale} slots={slots} notes /></div>
          : <div className="empty"><h2 className="t16 w6">This chapter is empty</h2><p className="c2">Split a written scene into pictures, bring in artwork, or add a blank picture.</p>
            <div className="bar wrap mid"><button className="btn p" onClick={() => s.go("map")}>Write a scene</button><button className="btn" onClick={() => void importInto()}><Icon name="upload" />Import artwork</button><button className="btn" onClick={() => setDialog("layouts")}><Icon name="layout-dashboard" />Choose a layout</button><button className="btn" onClick={() => addPanels([newPanel()])}><Icon name="plus" />Blank picture</button></div></div>)}
      </div>
      {strip && strip.sequences.length > 0 && <ChapterMap strip={strip} assets={s.assets} stage={stage} scale={scale} selected={P?.id} />}
      {P && tool !== "mark" && (!phone || tool === "crop") && <div className="g2 float top" role="toolbar" aria-label="Picture">
        {tool === "crop" ? <><span className="t12 c2 padx">Drag the picture to reframe it</span><input type="range" aria-label="Crop zoom" min={1} max={4} step={.01} value={P.crop.zoom} onChange={e => commit(d => mapPanel(d, P.id, p => ({ ...p, crop: { ...p.crop, zoom: Number(e.target.value) } })), "zoom" + P.id)} /><button className="btn sm p" onClick={() => setTool("select")}>Done</button></> : <>
          <button className="btn sm q" onClick={() => { setTab("draw"); setSide(true); }}><Icon name="sparkles" />Draw</button><button className="btn sm q" onClick={() => void importInto(P)}><Icon name="upload" />{P.assetId ? "Replace" : "Import"}</button>
          <button className="btn sm q" disabled={!P.assetId || P.locked} onClick={() => setTool("crop")}><Icon name="crop" />Crop</button><button className="btn sm q" onClick={() => setTool("mark")}><Icon name="marquee-2" />Mark area</button>
          <button className="btn sm" aria-pressed={P.approved} disabled={!P.takeId && !P.assetId} onClick={approve}><Icon name="check" />{P.approved ? "Approved" : "Approve"}</button>
          <Menu label="More for this picture" items={more} /></>}</div>}
      {tool === "mark" && <div className="g2 float top"><span className="t12 c2 padx">Drag over the part of a picture to change</span><button className="btn sm" onClick={() => setTool("select")}>Cancel</button></div>}
      {!phone && <div className="g2 float bottom" role="toolbar" aria-label="Tools">
        <button className="btn q ic" aria-label="Select" aria-pressed={tool === "select"} title="Select (V)" onClick={() => setTool("select")}><Icon name="pointer" /></button>
        <button className="btn q ic" aria-label="Move around" aria-pressed={tool === "pan"} title="Move around (H)" onClick={() => setTool("pan")}><Icon name="hand-stop" /></button><i className="rule" />
        <Menu label="Add picture" text="Picture" icon="photo" className="btn q" up items={pictures} />
        <Menu label="Add lettering" text="Lettering" icon="message" className="btn q" up items={letters} /><i className="rule" />
        {history}<i className="rule" />
        <button className="btn q ic" aria-label="Zoom out" onClick={() => zoom(z => z / 1.2)}><Icon name="minus" /></button><button className="btn q pct" aria-label={`${Math.round(scale * 100)}%, fit to window`} title="Fit to window" onClick={() => { const w = stage.current!.clientWidth; zoom(() => (w - (w < 600 ? 32 : 160)) / STRIP_WIDTH); }}>{Math.round(scale * 100)}%</button><button className="btn q ic" aria-label="Zoom in" onClick={() => zoom(z => z * 1.2)}><Icon name="plus" /></button>
      </div>}
    </main>

    {phone && !side && tool === "select" && strip && strip.sequences.length > 0 && <div className="acts" role="toolbar" aria-label={P ? "Picture" : letter ? "Lettering" : "Chapter"}>
      {P ? <><Act icon="sparkles" name="Draw" ai={!P.assetId && !P.takeId} run={() => show("draw")} /><Act icon="adjustments" name="Edit" run={() => show("edit")} /><Act icon="crop" name="Crop" off={!P.assetId || P.locked} run={() => setTool("crop")} />
          <Act icon="check" name={P.approved ? "Approved" : "Approve"} on={P.approved} off={!P.takeId && !P.assetId} run={approve} /><Menu label="More for this picture" up className="act" text="More" items={[{ label: P.assetId ? "Replace with my artwork" : "Import artwork", icon: "upload", run: () => void importInto(P) }, { label: "Change only part of it", icon: "marquee-2", run: () => { setTab("draw"); setTool("mark"); } }, ...more]} /></>
        : letter ? <><Act icon="pencil" name="Write" run={() => setWriting(letter.id)} /><Act icon="adjustments" name="Style" run={() => show("edit")} /><Act icon="trash" name="Delete" run={remove} /></>
        : <>{empty && <Act icon="sparkles" name="Draw all" ai run={() => show("draw")} />}<Menu label="Add picture" text="Picture" icon="photo" className="act" up items={pictures} /><Menu label="Add lettering" text="Lettering" icon="typography" className="act" up items={letters} /><Act icon="message" name="Partner" run={() => show("partner")} /></>}
      {(P || letter) && <Act icon="x" name="Done" run={() => { s.select(null); setPreview(null); }} />}</div>}
    {(!phone || side) && <aside className={"gp right" + (side ? " open" : "")}>{phone ? <header className="sheet-head"><h2 className="t16 w6 grow">{tab === "partner" ? "Partner" : tab === "edit" ? P ? "Edit picture" : letter ? "Lettering" : "Scene" : P ? "Draw picture" : "Draw"}</h2><button className="btn sm" onClick={() => setSide(false)}>Done</button></header> : <div className="tabs" role="tablist" aria-label="Side panel">{([["partner", "Partner"], ["edit", "Edit"], ["draw", "Draw"]] as const).map(([k, name]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setSide(tab !== k || !side); setTab(k); if (k !== "draw") setPreview(null); }}>{name}</button>)}</div>}
      {tab === "partner" && <Partner onLeave={() => setSide(false)} />}{tab === "edit" && <Inspector sequence={seq} picked={picked?.panel ?? null} letter={letter} onDelete={remove} />}{tab === "draw" && <Draw key={picked?.panel.id ?? seq?.id ?? "all"} sequence={seq} panel={picked?.panel ?? null} preview={peek} onPreview={setPreview} onSent={() => { if (phone && !picked) setSide(false); }} />}</aside>}
    {dialog === "versions" && <Versions onClose={() => setDialog(null)} />}{dialog === "notes" && <Pacing onClose={() => setDialog(null)} onShow={id => choose("panel", id, true)} />}{dialog === "layouts" && <Layouts picked={picked ? seq!.panels.length - picked.index : 0} onClose={() => setDialog(null)} onAdd={t => { addPanels(templatePanels(t)); setDialog(null); }} onArrange={t => { commit(d => mapSequence(d, seq!.id, q => arrange(q, picked!.index, t))); setDialog(null); s.toast("Rearranged. The pictures themselves haven’t changed.", { undo: chapter.undo }); }} />}
    {dialog === "export" && <ExportDialog sequenceId={seq?.id ?? null} onClose={() => setDialog(null)} />}
  </div>;
}

const Act = ({ icon, name, run, ai, on, off }: { icon: string; name: string; run: () => void; ai?: boolean; on?: boolean; off?: boolean }) => <button className={"act" + (ai ? " ai" : "")} aria-pressed={on} disabled={off} onClick={run}><Icon name={icon} size={20} />{name}</button>;
/** A template either adds empty pictures or rearranges the ones already there. */
function Layouts({ picked, onAdd, onArrange, onClose }: { picked: number; onAdd: (t: Template) => void; onArrange: (t: Template) => void; onClose: () => void }) {
  const [t, setT] = useState(TEMPLATES[0]);
  return <Modal title="Layouts" wide onClose={onClose}><div className="templates">{TEMPLATES.map(x => { const boxes = layoutSequence(newSequence({ panels: templatePanels(x), end: 0 })), k = 100 / STRIP_WIDTH, high = Math.max(...Object.values(boxes.panels).map(b => b.y + b.h));
    return <button key={x.id} className="template" aria-pressed={t.id === x.id} onClick={() => setT(x)}><i aria-hidden="true" style={{ height: 130 }}>{Object.values(boxes.panels).map((b, i) => { const s = Math.min(k, 118 / high); return <i key={i} style={{ left: `calc(50% + ${(b.x - STRIP_WIDTH / 2) * s}px)`, top: 6 + b.y * s, width: b.w * s, height: b.h * s }} />; })}</i><strong>{x.name}</strong><span>{x.use}</span></button>; })}</div>
    <div className="bar end wrap">{picked > 0 && <button className="btn" onClick={() => onArrange(t)}>Arrange {Math.min(picked, t.slots.length) === 1 ? "this picture" : `${Math.min(picked, t.slots.length)} pictures from here`}</button>}<button className="btn p" onClick={() => onAdd(t)}>Add {t.slots.length === 1 ? "an empty picture" : `${t.slots.length} empty pictures`}</button></div></Modal>;
}
function Pacing({ onClose, onShow }: { onClose: () => void; onShow: (id: string) => void }) {
  const s = useStudio(), [notes, setNotes] = useState<Note[] | null>(null), { flush, commit } = s.chapter, url = `${s.path}/chapters/${s.chapter.id}/notes`;
  useEffect(() => { let on = true; void flush().then(() => api<Note[]>("POST", url, {})).then(x => { if (on) setNotes(x); }, () => { if (on) setNotes([]); }); return () => { on = false; }; }, [flush, url]);
  const use = (n: Note) => { commit(d => mapPanel(d, n.panelId, p => ({ ...p, ...(n.patch.gap === undefined ? {} : { gap: n.patch.gap }), ...(n.patch.h === undefined ? {} : { h: n.patch.h }), ...(n.patch.shot ? { direction: { ...(p.direction ?? { angle: "level", energy: "still", mood: "calm", time: "day", weather: "clear" }), shot: n.patch.shot } } : {}) }))); setNotes(x => x!.filter(o => o.id !== n.id)); };
  return <Modal title="Pacing notes" onClose={onClose}><p className="c2"><span className="sim">Simulated</span> The director read the chapter as one long scroll. Take what helps.</p>
    {!notes ? <p className="c2" role="status">Reading…</p> : !notes.length ? <p>Nothing to change. It reads well.</p> : <ul className="notes">{notes.map(n => <li key={n.id}><strong>{n.title}</strong><span className="c2">{n.why}</span><span className="bar"><button className="btn sm p" onClick={() => use(n)}>Use it</button><button className="btn sm" onClick={() => { onShow(n.panelId); onClose(); }}>Show me</button><button className="btn sm q" onClick={() => setNotes(notes.filter(o => o.id !== n.id))}>Dismiss</button></span></li>)}</ul>}</Modal>;
}
function Versions({ onClose }: { onClose: () => void }) {
  const s = useStudio(), at = `${s.path}/chapters/${s.chapter.id}/versions`, [list, setList] = useState<ChapterVersion[] | null>(null), [label, setLabel] = useState("");
  const load = useCallback(() => api<ChapterVersion[]>("GET", at).then(setList), [at]);
  useEffect(() => { void load().catch(() => setList([])); }, [load]);
  return <Modal title="Chapter versions" onClose={onClose}><form className="bar" onSubmit={async e => { e.preventDefault(); if (await s.chapter.flush()) { await s.act(() => api("POST", at, { label })); setLabel(""); await load(); } }}>
    <input className="inp grow" aria-label="Version name" placeholder="Name this version" maxLength={200} value={label} onChange={e => setLabel(e.target.value)} /><button className="btn p">Save version</button></form>
    <p className="c2 t12">The strip is also kept automatically about every five minutes while you work.</p>
    <ul className="history">{list?.map(v => <li key={v.id}><span><strong>{v.label}</strong><span className="c3 t12">{when(v.at)}</span></span>
      <button className="btn sm" onClick={async () => { if (!await s.chapter.flush()) return; await s.act(() => api("POST", `${at}/${v.id}`)); s.select(null); await s.chapter.reload(); onClose(); s.toast("Restored. What you had before is saved as a version too."); }}>Restore</button></li>)}
      {list && !list.length && <li className="c2">No versions yet.</li>}</ul></Modal>;
}
