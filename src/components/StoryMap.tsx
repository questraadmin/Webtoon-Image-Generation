"use client";
import { useState } from "react";
import { beatsToSequence, planBeats } from "../domain/plan.ts";
import { CARD_KINDS, type Card, type CardKind } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { PartnerSide } from "./Partner.tsx";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Menu, Seg, Status } from "./ui.tsx";

const ORDER: CardKind[] = ["premise", "character", "scene", "world", "arc", "style", "note"];

export function StoryMap() {
  const s = useStudio(), [tab, setTab] = useState<CardKind | "all" | "canon">("all"), [drag, setDrag] = useState<Card | null>(null);
  const shown = ORDER.filter(k => tab === "all" || tab === "canon" || k === tab);
  const drop = (over: Card) => {
    if (!drag || drag.id === over.id || drag.kind !== over.kind) return;
    const list = s.cards.filter(c => c.kind === over.kind && c.id !== drag.id), i = list.findIndex(c => c.id === over.id);
    const after = drag.sort < over.sort, before = after ? over.sort : list[i - 1]?.sort ?? over.sort - 1, next = after ? list[i + 1]?.sort ?? over.sort + 1 : over.sort;
    void s.act(() => api("PATCH", `${s.path}/cards/${drag.id}`, { sort: (before + next) / 2 }));
  };
  return <div className="split">
    <main className="gp stage dots thin" aria-label="Story Map" onClick={e => { if (e.target === e.currentTarget) s.selectCard(null); }}>
      {s.cards.length > 0 && <div className="map-bar"><Seg label="Show" value={tab} onChange={setTab} options={[["all", "Everything"], ["canon", "Canon only"], ...CARD_KINDS.filter(k => k !== "premise" && k !== "note").map(k => [k, KIND[k].many] as const)]} />
        <span className="c2 t12">{s.cards.filter(c => c.status === "canon").length} of {s.cards.length} in canon</span></div>}
      {!s.cards.length ? <div className="begin"><h2 className="t20 w6">Where does this story begin?</h2><p className="c2">Start anywhere. You can draw before the rest is written.</p>
        <div className="begin-ways">{(["premise", "character", "scene"] as const).map(k => <button key={k} onClick={() => s.editCard({ kind: k })}><Icon name={KIND[k].icon} size={20} /><strong>{{ premise: "With an idea", character: "With a character", scene: "With a scene" }[k]}</strong><span className="c2">{KIND[k].hint}</span></button>)}</div></div>
      : <div className="sections">{shown.map(kind => {
        const cards = s.cards.filter(c => c.kind === kind && (tab !== "canon" || c.status === "canon"));
        if (tab === "canon" && !cards.length) return null;
        return <section key={kind} className={"section k-" + kind + (tab === kind ? " solo" : "")} aria-label={KIND[kind].many}>
          <header><h2 className="t13 w6">{KIND[kind].many}</h2><span className="c3 t12">{!cards.length && KIND[kind].hint}</span>
            <button className="btn q sm" aria-label={`Add ${KIND[kind].name.toLowerCase()}`} onClick={() => s.editCard({ kind })}><Icon name="plus" size={14} />Add</button></header>
          <div className="cards">{cards.map(c => <CardTile key={c.id} card={c} onDrag={setDrag} onDrop={() => drop(c)} />)}</div>
        </section>; })}
        {tab === "canon" && !s.cards.some(c => c.status === "canon") && <p className="c2 pad">Nothing is canon yet. Open a card and mark it as canon once it’s settled.</p>}</div>}
    </main>
    <PartnerSide />
  </div>;
}

function CardTile({ card: c, onDrag, onDrop }: { card: Card; onDrag: (c: Card | null) => void; onDrop: () => void }) {
  const s = useStudio(), on = s.cardId === c.id, links = s.links.filter(l => l.fromId === c.id || l.toId === c.id);
  const face = c.kind === "character" || c.kind === "world" || c.kind === "style" ? s.references.filter(r => r.cardId === c.id && r.status !== "replaced").sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved"))[0] : undefined;
  const used = c.kind === "scene" && s.chapter.doc?.sequences.some(q => q.sceneId === c.id);
  function split() {
    const beats = planBeats(c.body);
    if (!beats.length) { s.toast("Write what happens in this scene first.", { bad: true }); s.editCard(c); return; }
    const seq = beatsToSequence(beats, c.title, c.id);
    s.chapter.commit(d => ({ ...d, sequences: [...d.sequences, seq] }));
    s.go("workshop"); s.select({ type: "sequence", id: seq.id });
    s.toast(`Split into ${beats.length} pictures, one for each sentence.`);
  }
  return <article className={"card tile " + c.status + (on ? " on" : "")} draggable onDragStart={() => onDrag(c)} onDragEnd={() => onDrag(null)} onDragOver={e => e.preventDefault()} onDrop={onDrop} onClick={() => s.selectCard(on ? null : c.id)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {face && <img src={assetUrl(face.assetId)} alt={face.label} draggable={false} />}
    <div className="tile-in"><div className="tile-top" onClick={e => e.stopPropagation()}><h3><button className="tile-title" aria-label={`Open ${c.title}`} onClick={() => s.editCard(c)}>{c.title}</button></h3><Menu label={`Options for ${c.title}`} items={[
          { label: c.status === "canon" ? "Move back to ideas" : "Make canon", icon: "check", run: () => void s.act(() => api("PATCH", `${s.path}/cards/${c.id}`, { status: c.status === "canon" ? "idea" : "canon" })) },
          { label: on ? "Stop sharing with partner" : "Ask the partner about this", icon: "message", run: () => s.selectCard(on ? null : c.id) },
          { label: "Delete", icon: "trash", danger: true, run: () => { void s.act(() => api("DELETE", `${s.path}/cards/${c.id}`)).then(() => s.toast("Deleted.", { undo: () => void s.act(() => api("POST", `${s.path}/cards/${c.id}/undelete`)) })); } }]} /></div>
      <div className="lab-row"><Status canon={c.status === "canon"} />{c.secret && <span className="tag">Hidden from them</span>}{c.needsReview && <span className="tag warn">Check this</span>}</div>{c.body && <p className="c2 clamp">{c.body}</p>}
      {links.length > 0 && <ul className="links">{links.slice(0, 4).map(l => { const other = s.cards.find(x => x.id === (l.fromId === c.id ? l.toId : l.fromId)); return other && <li key={l.id} className="c3 t12"><Icon name="link" size={12} />{other.title}{l.label && `, ${l.label}`}</li>; })}</ul>}
      {c.kind === "scene" && <div className="bar" onClick={e => e.stopPropagation()}><button className="btn sm" disabled={!s.chapter.doc} onClick={split}>{used ? "Split again" : "Split into pictures"}</button></div>}
    </div></article>;
}
