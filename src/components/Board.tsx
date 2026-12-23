"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { askInBody, SPARKS, splitCapture } from "../domain/sparks.ts";
import { BOARD_COLORS, type BoardItem, type Card, type CardKind, type Link } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { SketchPad } from "./SketchPad.tsx";
import { KIND, useStudio } from "./studio.ts";
import { Commit, Icon, Menu, pickFiles, Status } from "./ui.tsx";

type View = { x: number; y: number; k: number };
type Spot = { x: number; y: number };
type Box = Spot & { w: number; h: number };
type Picked = { type: "card" | "item" | "link"; id: string } | null;
/** A card being written that is not saved yet. An empty one simply disappears. */
type Draft = Spot & { kind: CardKind; text: string; hint: string };
type Gesture = { sx: number; sy: number; moved: boolean } & (
  | { kind: "pan"; vx: number; vy: number }
  | { kind: "move"; type: "card" | "item"; id: string; field: string; from: Record<string, Spot> }
  | { kind: "size"; type: "card" | "item"; id: string; w: number; h: number }
  | { kind: "link"; from: string });

const KINDS: CardKind[] = ["note", "character", "scene", "world", "arc", "style", "premise"];
const WIDTH = (c: Card) => c.w ?? (c.kind === "note" ? 208 : 264);
const TINT: Record<string, string> = { "": "Plain", sand: "Sand", rose: "Rose", sky: "Sky", moss: "Moss", plum: "Plum" };
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Somewhere to start when nothing is on the board. Each becomes a real card once something is written. */
const STARTERS: { kind: CardKind; x: number; y: number; hint: string; tilt: number }[] = [
  { kind: "premise", x: -150, y: -210, hint: "What is this story about, in one breath?", tilt: -1 },
  { kind: "character", x: -400, y: -30, hint: "Who is it about? Name: a few words about them", tilt: 1.5 },
  { kind: "world", x: 110, y: -40, hint: "Where does it happen, and what is strange there?", tilt: -2 },
  { kind: "scene", x: -150, y: 130, hint: "What is the first thing that goes wrong?", tilt: 1 },
];

/** Cards made elsewhere have no place yet. Stack them in columns below what is already arranged. */
function arrange(cards: Card[], items: BoardItem[]) {
  const loose = cards.filter(c => c.x == null || c.y == null);
  if (!loose.length) return [];
  const placed = cards.filter(c => c.x != null && c.y != null);
  const left = placed.length || items.length ? Math.min(...placed.map(c => c.x!), ...items.map(i => i.x)) : -560;
  const top = placed.length || items.length ? Math.max(...placed.map(c => c.y! + 260), ...items.map(i => i.y + i.h)) + 60 : -240;
  const columns = [0, 0, 0, 0];
  return loose.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.sort - b.sort).map(c => {
    const i = columns.indexOf(Math.min(...columns)), y = columns[i];
    columns[i] += 110 + Math.min(5, Math.ceil(c.body.length / 34)) * 20;
    return { id: c.id, x: left + i * 290, y: top + y };
  });
}

export function Board({ fresh }: { fresh?: string | null }) {
  const s = useStudio(), stage = useRef<HTMLElement>(null), key = "ms-board-" + s.project.id;
  const [view, setView] = useState<View | null>(null), [picked, setPicked] = useState<Picked>(null);
  const [edit, setEdit] = useState<{ id: string; field: string; title: string; body: string } | null>(null), [draft, setDraft] = useState<Draft | null>(null);
  const [over, setOver] = useState<Record<string, Partial<Box>>>({}), [sizes, setSizes] = useState<Record<string, { w: number; h: number }>>({});
  const [linking, setLinking] = useState<{ from: string; to: Spot | null } | null>(null), [sketch, setSketch] = useState(false);
  const gesture = useRef<Gesture | null>(null), touches = useRef(new Map<number, Spot>()), arranged = useRef("");
  const v = view ?? { x: 0, y: 0, k: 1 };

  const spot = (c: Card): Spot => ({ x: over[c.id]?.x ?? c.x ?? 0, y: over[c.id]?.y ?? c.y ?? 0 });
  const box = (i: BoardItem): Box => ({ x: i.x, y: i.y, w: i.w, h: i.h, ...over[i.id] });
  const cardBox = (c: Card): Box => ({ ...spot(c), w: over[c.id]?.w ?? WIDTH(c), h: sizes[c.id]?.h ?? 120 });
  const toWorld = (cx: number, cy: number): Spot => { const r = stage.current!.getBoundingClientRect(); return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }; };
  const centre = (): Spot => { const r = stage.current!.getBoundingClientRect(); return { x: (r.width / 2 - v.x) / v.k, y: (r.height / 2 - v.y) / v.k }; };

  const fit = useCallback(() => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return;
    const boxes: Box[] = [...s.cards.filter(c => c.x != null).map(c => ({ x: c.x!, y: c.y!, w: WIDTH(c), h: 180 })), ...s.board];
    if (!boxes.length) return setView({ x: r.width / 2, y: r.height / 2, k: 1 });
    const x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y)), x1 = Math.max(...boxes.map(b => b.x + b.w)), y1 = Math.max(...boxes.map(b => b.y + b.h));
    const k = clamp(Math.min((r.width - 96) / (x1 - x0), (r.height - 200) / (y1 - y0)), .25, 1);
    setView({ x: r.width / 2 - (x0 + x1) / 2 * k, y: r.height / 2 - (y0 + y1) / 2 * k, k });
  }, [s.cards, s.board]);

  // Give cards from the list, the partner or an older version a place, once.
  const loose = s.cards.filter(c => c.x == null).map(c => c.id).join();
  useEffect(() => {
    if (!loose || arranged.current === loose) return;
    arranged.current = loose;
    void s.act(() => api("POST", s.path + "/board/move", { cards: arrange(s.cards, s.board) }));
  }, [loose]);
  // Come back to where the creator left the board, or show everything the first time.
  useEffect(() => {
    if (view || loose) return;
    try { const saved = JSON.parse(localStorage.getItem(key) ?? "null"); if (saved && Number.isFinite(saved.x + saved.y + saved.k)) return setView(saved); } catch { /* start fresh */ }
    fit();
  }, [view, loose, key, fit]);
  useEffect(() => { if (view) try { localStorage.setItem(key, JSON.stringify(view)); } catch { /* private window */ } }, [view, key]);
  // Lines between cards need to know how tall each card turned out.
  useLayoutEffect(() => {
    const next: Record<string, { w: number; h: number }> = {}; let changed = false;
    stage.current?.querySelectorAll<HTMLElement>("[data-card]").forEach(el => {
      const id = el.dataset.card!, w = el.offsetWidth, h = el.offsetHeight;
      next[id] = { w, h }; if (sizes[id]?.w !== w || sizes[id]?.h !== h) changed = true;
    });
    if (changed) setSizes(next);
  });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("textarea,.menu,dialog")) return;
      e.preventDefault();
      const r = el.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      setView(old => {
        const o = old ?? { x: 0, y: 0, k: 1 };
        if (!e.ctrlKey && !e.metaKey) return { ...o, x: o.x - e.deltaX, y: o.y - e.deltaY };
        const k = clamp(o.k * Math.exp(-e.deltaY / 300), .2, 2);
        return { k, x: px - (px - o.x) * k / o.k, y: py - (py - o.y) * k / o.k };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const zoom = (factor: number) => { const r = stage.current!.getBoundingClientRect(), k = clamp(v.k * factor, .2, 2); setView({ k, x: r.width / 2 - (r.width / 2 - v.x) * k / v.k, y: r.height / 2 - (r.height / 2 - v.y) * k / v.k }); };

  const pick = (p: Picked) => { setPicked(p); s.selectCard(p?.type === "card" ? p.id : null); };
  const patchCard = (id: string, body: object) => s.act(() => api<Card>("PATCH", `${s.path}/cards/${id}`, body));
  const startEdit = (c: Card, field: string, body = c.body) => { pick({ type: "card", id: c.id }); setEdit({ id: c.id, field, title: c.title, body: c.kind === "note" ? body || c.title : body }); };
  /** Save what was typed on the card. A note is named after its own first words. */
  function commit() {
    if (!edit) return;
    setEdit(null);
    const zone = s.board.find(i => i.id === edit.id), c = s.cards.find(x => x.id === edit.id);
    if (zone) { if (edit.title.trim() !== zone.label) void s.act(() => api("PATCH", `${s.path}/board/items/${zone.id}`, { label: edit.title.trim() })); return; }
    if (!c) return;
    const next = c.kind === "note" ? { title: splitCapture(edit.body, "note").title || c.title, body: edit.body.trim() } : { title: edit.title.trim() || c.title, body: edit.body.replace(/\s+$/, "") };
    if (next.title !== c.title || next.body !== c.body) void patchCard(c.id, next);
  }
  async function commitDraft() {
    const d = draft; setDraft(null);
    if (!d?.text.trim()) return;
    const made = await s.act(() => api<Card>("POST", s.path + "/cards", { ...splitCapture(d.text, d.kind), ...(d.kind === "note" ? { body: d.text.trim() } : {}), kind: d.kind, x: d.x, y: d.y }));
    if (made) pick({ type: "card", id: made.id });
  }
  const begin = (kind: CardKind, at?: Spot, hint?: string) => {
    const c = at ?? centre(), n = s.cards.length % 5;
    setEdit(null); pick(null);
    setDraft({ kind, text: "", hint: hint ?? (kind === "note" ? "Type anything" : `${KIND[kind].name}: ${KIND[kind].hint.toLowerCase()}`), x: Math.round(at ? c.x : c.x - 104 + n * 18), y: Math.round(at ? c.y : c.y - 60 + n * 18) });
  };
  async function addPictures(files: File[], at?: Spot) {
    const assets = await s.addArtwork(files), c = at ?? centre();
    await s.act(async () => { for (const [i, a] of assets.entries()) { const w = 260, h = Math.round(w * a.height / a.width);
      await api("POST", s.path + "/board/items", { kind: "picture", assetId: a.id, x: Math.round(c.x - w / 2 + i * 28), y: Math.round(c.y - h / 2 + i * 28), w, h }); } });
    return assets.length > 0;
  }
  const addZone = () => { const c = centre(); void s.act(() => api<BoardItem>("POST", s.path + "/board/items", { kind: "zone", label: "New group", x: Math.round(c.x - 300), y: Math.round(c.y - 200), w: 600, h: 400 })).then(z => z && setPicked({ type: "item", id: z.id })); };
  const connect = (from: string, to: string) => { setLinking(null); if (from !== to) void s.act(() => api<Link>("POST", s.path + "/links", { fromId: from, toId: to, label: "" })).then(l => l && pick({ type: "link", id: l.id })); };
  function remove(p: Picked) {
    if (!p) return;
    pick(null); setEdit(null);
    if (p.type === "link") void s.act(() => api("DELETE", `${s.path}/links/${p.id}`));
    else if (p.type === "item") void s.act(() => api("DELETE", `${s.path}/board/items/${p.id}`));
    else void s.act(() => api("DELETE", `${s.path}/cards/${p.id}`)).then(() => s.toast("Deleted.", { undo: () => void s.act(() => api("POST", `${s.path}/cards/${p.id}/undelete`)) }));
  }

  function down(e: ReactPointerEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    if (e.button > 1 || t.closest("input,textarea,button,dialog,.board-ui")) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    const base = { sx: e.clientX, sy: e.clientY, moved: false }, el = t.closest<HTMLElement>("[data-card],[data-item]"), handle = t.closest<HTMLElement>("[data-handle]")?.dataset.handle;
    const card = el?.dataset.card, id = card ?? el?.dataset.item;
    if (!id || e.button === 1 || touches.current.size > 1) { gesture.current = { ...base, kind: "pan", vx: v.x, vy: v.y }; return; }
    if (linking && card) return connect(linking.from, card);
    if (handle === "link") { setLinking({ from: id, to: toWorld(e.clientX, e.clientY) }); gesture.current = { ...base, kind: "link", from: id }; return; }
    const c = s.cards.find(x => x.id === id), item = s.board.find(x => x.id === id), b = c ? cardBox(c) : box(item!);
    if (handle === "size") { gesture.current = { ...base, kind: "size", type: card ? "card" : "item", id, w: b.w, h: b.h }; return; }
    const from: Record<string, Spot> = { [id]: { x: b.x, y: b.y } };
    // A group carries whatever sits inside it.
    if (item?.kind === "zone") {
      const inside = (q: Box) => q.x + q.w / 2 > b.x && q.x + q.w / 2 < b.x + b.w && q.y + q.h / 2 > b.y && q.y + q.h / 2 < b.y + b.h;
      for (const x of s.cards) { const q = cardBox(x); if (inside(q)) from[x.id] = { x: q.x, y: q.y }; }
      for (const x of s.board) { const q = box(x); if (x.kind === "picture" && inside(q)) from[x.id] = { x: q.x, y: q.y }; }
    }
    gesture.current = { ...base, kind: "move", type: card ? "card" : "item", id, field: t.closest<HTMLElement>("[data-field]")?.dataset.field ?? "body", from };
  }
  function move(e: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current, before = touches.current.get(e.pointerId);
    if (!g || !before) return;
    // Two fingers zoom around the point between them.
    if (touches.current.size === 2) {
      const other = [...touches.current].find(([id]) => id !== e.pointerId)![1], r = stage.current!.getBoundingClientRect();
      const was = Math.hypot(before.x - other.x, before.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const px = (e.clientX + other.x) / 2 - r.left, py = (e.clientY + other.y) / 2 - r.top, k = clamp(v.k * (was ? now / was : 1), .2, 2);
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); g.moved = true;
      setView({ k, x: px - (px - v.x) * k / v.k + (e.clientX - before.x) / 2, y: py - (py - v.y) * k / v.k + (e.clientY - before.y) / 2 });
      gesture.current = { ...g, kind: "pan", vx: v.x, vy: v.y, sx: e.clientX, sy: e.clientY };
      return;
    }
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) < 5) return;
    g.moved = true;
    if (g.kind === "pan") setView({ ...v, x: g.vx + dx, y: g.vy + dy });
    else if (g.kind === "link") setLinking({ from: g.from, to: toWorld(e.clientX, e.clientY) });
    else if (g.kind === "move") setOver(Object.fromEntries(Object.entries(g.from).map(([id, p]) => [id, { x: Math.round(p.x + dx / v.k), y: Math.round(p.y + dy / v.k) }])));
    else if (g.type === "card") setOver({ [g.id]: { w: Math.round(clamp(g.w + dx / v.k, 160, 560)) } });
    else { const w = clamp(g.w + dx / v.k, 80, 2400), zone = s.board.find(i => i.id === g.id)?.kind === "zone"; setOver({ [g.id]: { w: Math.round(w), h: Math.round(zone ? clamp(g.h + dy / v.k, 80, 2400) : w * g.h / g.w) } }); }
  }
  function up(e: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current;
    touches.current.delete(e.pointerId);
    if (!g || touches.current.size) return;
    gesture.current = null;
    if (g.kind === "pan") { if (!g.moved) { pick(null); setLinking(null); } return; }
    if (g.kind === "link") {
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-card]")?.dataset.card;
      // A plain click on the handle waits for the next card that is clicked.
      if (!g.moved) setLinking({ from: g.from, to: null }); else if (hit) connect(g.from, hit); else setLinking(null);
      return;
    }
    const c = s.cards.find(x => x.id === g.id), item = s.board.find(x => x.id === g.id);
    if (!g.moved) {
      if (g.kind !== "move") return;
      if (c) startEdit(c, c.kind === "note" ? "body" : g.field);
      else if (item) { setPicked({ type: "item", id: item.id }); s.selectCard(null); if (item.kind === "zone") setEdit({ id: item.id, field: "label", title: item.label, body: "" }); }
      return;
    }
    const done = () => setOver({});
    if (g.kind === "move") {
      const cards = s.cards.filter(x => over[x.id]).map(x => ({ id: x.id, x: over[x.id].x, y: over[x.id].y })), items = s.board.filter(x => over[x.id]).map(x => ({ id: x.id, x: over[x.id].x, y: over[x.id].y }));
      void s.act(() => api("POST", s.path + "/board/move", { cards, items })).then(done);
      if (!picked || picked.id !== g.id) pick({ type: g.type, id: g.id });
    } else if (g.type === "card") void patchCard(g.id, { w: over[g.id]?.w }).then(done);
    else void s.act(() => api("PATCH", `${s.path}/board/items/${g.id}`, { w: over[g.id]?.w, h: over[g.id]?.h })).then(done);
  }
  function keys(e: KeyboardEvent<HTMLElement>) {
    const t = e.target as HTMLElement, typing = t.matches("input,textarea");
    if (e.key === "Escape") { if (typing) t.blur(); else { pick(null); setLinking(null); } return; }
    if (typing || t.closest(".board-ui,dialog")) return;
    const card = t.closest<HTMLElement>("[data-card]")?.dataset.card, c = card && s.cards.find(x => x.id === card);
    if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); startEdit(c, c.kind === "note" ? "body" : "title"); }
    else if (picked && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); remove(picked); }
  }
  function dropFiles(e: DragEvent<HTMLElement>) {
    const files = [...e.dataTransfer.files].filter(f => f.type.startsWith("image/"));
    if (!files.length) return;
    e.preventDefault(); void addPictures(files, toWorld(e.clientX, e.clientY));
  }

  const chosen = picked?.type === "card" ? s.cards.find(c => c.id === picked.id) : undefined, chosenItem = picked?.type === "item" ? s.board.find(i => i.id === picked.id) : undefined;
  const chosenLink = picked?.type === "link" ? s.links.find(l => l.id === picked.id) : undefined;
  const mid = (id: string): Spot | null => { const c = s.cards.find(x => x.id === id); if (!c) return null; const b = cardBox(c); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
  const anchor = chosen ? cardBox(chosen) : chosenItem ? box(chosenItem) : chosenLink ? (() => { const a = mid(chosenLink.fromId), b = mid(chosenLink.toId); return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: 0, h: 0 } : null; })() : null;
  const empty = !s.cards.length && !s.board.length && !draft;

  return <main ref={stage} className={"gp board dots" + (linking ? " linking" : "")} aria-label="Story Map" style={{ backgroundPosition: `${v.x}px ${v.y}px`, backgroundSize: `${24 * v.k}px ${24 * v.k}px` }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} onDragOver={e => e.preventDefault()} onDrop={dropFiles}
    onDoubleClick={e => { if (!(e.target as HTMLElement).closest("[data-card],[data-item],.board-ui,button,textarea,input")) begin("note", toWorld(e.clientX - 104 * v.k, e.clientY - 30 * v.k)); }}>
    <div className="board-world" style={{ transform: `translate(${v.x}px,${v.y}px) scale(${v.k})` }}>
      {s.board.filter(i => i.kind === "zone").map(i => { const b = box(i), on = picked?.id === i.id;
        return <section key={i.id} className={"zone" + (on ? " on" : "")} style={{ left: b.x, top: b.y, width: b.w, height: b.h }} aria-label={`Group: ${i.label || "unnamed"}`}>
          <div className="zone-tab" data-item={i.id} data-field="label">{edit?.id === i.id
            ? <input autoFocus aria-label="Group name" maxLength={100} value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            : <span>{i.label || "Unnamed group"}</span>}</div>
          {on && <i className="grip" data-item={i.id} data-handle="size" aria-hidden="true" />}</section>; })}
      <svg className="board-lines" aria-hidden="true">
        {s.links.map(l => { const a = mid(l.fromId), b = mid(l.toId); return a && b && <line key={l.id} className={picked?.id === l.id ? "on" : ""} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
        {linking?.to && mid(linking.from) && <line className="draft" x1={mid(linking.from)!.x} y1={mid(linking.from)!.y} x2={linking.to.x} y2={linking.to.y} />}
      </svg>
      {s.board.filter(i => i.kind === "picture").map(i => { const b = box(i), on = picked?.id === i.id;
        return <figure key={i.id} className={"pin" + (on ? " on" : "")} data-item={i.id} style={{ left: b.x, top: b.y, width: b.w, height: b.h }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl(i.assetId!)} alt={i.label || "Mood picture"} draggable={false} />{on && <i className="grip" data-handle="size" aria-hidden="true" />}</figure>; })}
      {s.links.map(l => { const a = mid(l.fromId), b = mid(l.toId); return a && b && <button key={l.id} className={"link-tag" + (l.label ? "" : " bare") + (picked?.id === l.id ? " on" : "")} style={{ left: (a.x + b.x) / 2, top: (a.y + b.y) / 2 }}
        aria-label={`Connection${l.label ? `: ${l.label}` : ""}`} onClick={() => pick({ type: "link", id: l.id })}>{l.label}</button>; })}
      {s.cards.map(c => { const p = spot(c), on = picked?.id === c.id, typing = edit?.id === c.id ? edit : null, note = c.kind === "note";
        const face = note ? undefined : s.references.filter(r => r.cardId === c.id && r.status !== "replaced").sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved"))[0];
        return <article key={c.id} data-card={c.id} tabIndex={0} aria-label={`${KIND[c.kind].name}: ${c.title}`} className={`bcard k-${c.kind} tint-${c.color || (note ? "sand" : "none")}` + (on ? " on" : "") + (fresh === c.id ? " fresh" : "") + (c.status === "canon" ? " canon" : "")}
          style={{ left: p.x, top: p.y, width: over[c.id]?.w ?? WIDTH(c) }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {face && <img className="bcard-face" src={assetUrl(face.assetId)} alt={face.label} draggable={false} />}
          {!note && <div className="bcard-kind"><Icon name={KIND[c.kind].icon} size={13} />{KIND[c.kind].name}{c.status === "canon" && <Status canon />}{c.needsReview && <span className="tag warn">Check this</span>}</div>}
          {!note && (typing ? <input className="bcard-title" data-field="title" autoFocus={typing.field === "title"} aria-label="Title" maxLength={200} value={typing.title} onChange={e => setEdit({ ...typing, title: e.target.value })}
            onBlur={e => { if (!e.relatedTarget || !e.currentTarget.parentElement!.contains(e.relatedTarget)) commit(); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); (e.currentTarget.parentElement!.querySelector("textarea") as HTMLElement).focus(); } }} />
            : <h3 className="bcard-title" data-field="title">{c.title}</h3>)}
          {typing ? <div className="grow-wrap" data-v={typing.body}><textarea data-field="body" autoFocus={typing.field !== "title"} aria-label="Text" maxLength={40000} rows={1} placeholder={note ? "Type anything" : KIND[c.kind].hint} value={typing.body}
            onFocus={e => { const n = e.currentTarget.value.length; e.currentTarget.setSelectionRange(n, n); }} onChange={e => setEdit({ ...typing, body: e.target.value })}
            onBlur={e => { if (!e.relatedTarget || !e.currentTarget.closest("article")!.contains(e.relatedTarget)) commit(); }} /></div>
            : (note ? c.body || c.title : c.body) ? <p className="bcard-body" data-field="body">{note ? c.body || c.title : c.body}</p> : <p className="bcard-body c3" data-field="body">{KIND[c.kind].hint}</p>}
          {on && !typing && <><i className="knob" data-handle="link" role="presentation" title="Drag to another card to connect them" /><i className="grip" data-handle="size" aria-hidden="true" /></>}
        </article>; })}
      {draft && <article className={`bcard on k-${draft.kind} tint-${draft.kind === "note" ? "sand" : "none"}`} style={{ left: draft.x, top: draft.y, width: draft.kind === "note" ? 208 : 264 }}>
        {draft.kind !== "note" && <div className="bcard-kind"><Icon name={KIND[draft.kind].icon} size={13} />{KIND[draft.kind].name}</div>}
        <div className="grow-wrap" data-v={draft.text || draft.hint}><textarea autoFocus aria-label={`New ${KIND[draft.kind].name.toLowerCase()}`} rows={1} maxLength={2000} placeholder={draft.hint} value={draft.text}
          onChange={e => setDraft({ ...draft, text: e.target.value })} onBlur={() => void commitDraft()} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey || draft.kind !== "note" && !e.shiftKey)) { e.preventDefault(); e.currentTarget.blur(); } }} /></div>
      </article>}
      {empty && STARTERS.map(x => <button key={x.kind} className={`starter k-${x.kind}`} style={{ left: x.x, top: x.y, rotate: `${x.tilt}deg` }} onClick={() => begin(x.kind, { x: x.x, y: x.y }, x.hint)}>
        <span className="bcard-kind"><Icon name={KIND[x.kind].icon} size={13} />{KIND[x.kind].name}</span>{x.hint}</button>)}
    </div>

    {empty && <p className="board-hint c2">Click a card to start there, or double-click anywhere to drop a note.</p>}
    {linking && !linking.to && <p className="board-hint c2" role="status">Now click the card to connect to. Press Esc to cancel.</p>}

    {anchor && !gesture.current?.moved && <div className="g2 board-ui card-bar" role="toolbar" aria-label={chosen ? `Tools for ${chosen.title}` : chosenLink ? "Connection tools" : "Tools"}
      style={{ left: clamp(v.x + (anchor.x + anchor.w / 2) * v.k, 200, (stage.current?.clientWidth ?? 9999) - 200), top: v.y + anchor.y * v.k < 64 ? v.y + (anchor.y + anchor.h) * v.k + 10 : v.y + anchor.y * v.k - 46 }}>
      {chosen && <>
        <Menu label="Change what this is" text={KIND[chosen.kind].name} icon={KIND[chosen.kind].icon} className="btn q sm" items={KINDS.filter(k => k !== chosen.kind).map(k => ({ label: `Turn into ${KIND[k].name.toLowerCase()}`, icon: KIND[k].icon, run: () => void patchCard(chosen.id, { kind: k }) }))} />
        <i className="rule" />
        {BOARD_COLORS.map(col => <button key={col} className={`dot tint-${col || "none"}`} aria-label={`Colour: ${TINT[col]}`} aria-pressed={(chosen.color ?? "") === col} title={TINT[col]} onClick={() => void patchCard(chosen.id, { color: col })} />)}
        <i className="rule" />
        <button className="btn q ic sm" aria-label="Ask me a question" title="Ask me a question" onClick={() => { const now = edit?.id === chosen.id ? edit.body : chosen.kind === "note" ? chosen.body || chosen.title : chosen.body; startEdit(chosen, "body", askInBody(now, SPARKS[chosen.kind].find(q => !now.includes(q)) ?? SPARKS[chosen.kind][0])); }}><Icon name="bulb" /></button>
        <button className="btn q ic sm" aria-label="Connect to another card" title="Connect to another card" aria-pressed={!!linking} onClick={() => setLinking(linking ? null : { from: chosen.id, to: null })}><Icon name="line" /></button>
        <button className="btn q ic sm" aria-label={chosen.status === "canon" ? "Move back to ideas" : "Make canon"} title={chosen.status === "canon" ? "Canon. Click to move back to ideas" : "Make canon"} aria-pressed={chosen.status === "canon"} onClick={() => void patchCard(chosen.id, { status: chosen.status === "canon" ? "idea" : "canon" })}><Icon name="check" /></button>
        <Menu label={`More for ${chosen.title}`} items={[{ label: "Open full details", icon: "layout-sidebar-right", run: () => { commit(); s.editCard(chosen); } },
          { label: "Delete", icon: "trash", danger: true, run: () => remove(picked) }]} /></>}
      {chosenItem && <><span className="c2 t12 padx">{chosenItem.kind === "zone" ? "Group" : "Picture"}</span><button className="btn q sm" onClick={() => remove(picked)}><Icon name="trash" size={14} />Remove</button></>}
      {chosenLink && <><Commit key={chosenLink.id} className="inp link-name" label="What connects them" value={chosenLink.label} maxLength={100} onSave={label => void s.act(() => api("POST", s.path + "/links", { fromId: chosenLink.fromId, toId: chosenLink.toId, label }))} />
        <button className="btn q ic sm" aria-label="Remove connection" onClick={() => remove(picked)}><Icon name="trash" /></button></>}
    </div>}

    <div className="g2 float bottom board-ui" role="toolbar" aria-label="Board tools">
      <button className="btn q word" title="Add a sticky note" onClick={() => begin("note")}><Icon name="note" />Note</button>
      <Menu label="Add a story card" text="Card" icon="cards" className="btn q word" up items={KINDS.filter(k => k !== "note").map(k => ({ label: KIND[k].name, icon: KIND[k].icon, run: () => begin(k) }))} />
      <Menu label="Add a picture" text="Picture" icon="photo" className="btn q word" up items={[{ label: "Choose pictures", icon: "upload", run: () => void pickFiles(true).then(f => addPictures(f)) }, { label: "Sketch one", icon: "brush", run: () => setSketch(true) }]} />
      <button className="btn q word" title="Add a group" onClick={addZone}><Icon name="marquee-2" />Group</button><i className="rule" />
      <button className="btn q ic" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Icon name="minus" /></button>
      <button className="btn q pct" aria-label="Zoom to 100%" onClick={() => zoom(1 / v.k)}>{Math.round(v.k * 100)}%</button>
      <button className="btn q ic" aria-label="Zoom in" onClick={() => zoom(1.25)}><Icon name="plus" /></button>
      <button className="btn q ic" aria-label="Show everything" title="Show everything" onClick={fit}><Icon name="maximize" /></button>
    </div>
    {sketch && <SketchPad title="Sketch on the board" action="Add to the board" note="Draw with a mouse, pen, or touch. Your sketch lands on the board as a mood picture." onClose={() => setSketch(false)} onAdd={file => addPictures([file])} />}
  </main>;
}
