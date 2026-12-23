"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { beatsToSequence, planBeats } from "../domain/plan.ts";
import { nextSteps, splitCapture, type Step } from "../domain/sparks.ts";
import { CARD_KINDS, type Card, type CardKind } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { Board } from "./Board.tsx";
import { PartnerSide } from "./Partner.tsx";
import { KIND, useStudio, type Studio } from "./studio.ts";
import { Icon, Menu, Seg, Status } from "./ui.tsx";

const ORDER: CardKind[] = ["premise", "character", "scene", "world", "arc", "style", "note"];
const JOT: Record<CardKind, string> = { character: "Rin: a night courier who hates mornings", scene: "What happens, in a line or two", world: "The harbour: fog every night", premise: "What is this story about?",
  arc: "Where the story is heading", style: "How it should look", note: "Anything at all" };

/** Turn a written scene into pictures in the open chapter, one for each sentence. */
function splitScene(s: Studio, c: Card) {
  const beats = planBeats(c.body);
  if (!beats.length) { s.toast("Write what happens in this scene first.", { bad: true }); s.editCard(c); return; }
  const seq = beatsToSequence(beats, c.title, c.id);
  s.chapter.commit(d => ({ ...d, sequences: [...d.sequences, seq] }));
  s.go("workshop"); s.select({ type: "sequence", id: seq.id });
  s.toast(`Split into ${beats.length} pictures, one for each sentence.`);
}

/** Type, press Enter, keep going. Ideas land on the map without opening anything. */
function Capture({ onAdded }: { onAdded: (id: string) => void }) {
  const s = useStudio(), [text, setText] = useState(""), [kind, setKind] = useState<CardKind>("character"), [busy, setBusy] = useState(false), box = useRef<HTMLInputElement>(null);
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const made = await s.act(() => api<Card>("POST", s.path + "/cards", { ...splitCapture(text, kind), kind }));
    setBusy(false);
    if (made) { setText(""); onAdded(made.id); }
    box.current?.focus();
  }
  return <form className="capture" onSubmit={e => void add(e)}>
    <div className="bar"><input ref={box} className="inp grow" aria-label="Jot an idea" placeholder={JOT[kind]} maxLength={2000} value={text} onChange={e => setText(e.target.value)} />
      <button className="btn p" disabled={!text.trim() || busy}><Icon name="plus" size={14} />Add</button></div>
    <div className="bar capture-kind"><span className="c3 t12">Add it as</span><Seg label="Kind of idea" value={kind} onChange={k => { setKind(k); box.current?.focus(); }} options={ORDER.map(k => [k, KIND[k].name] as const)} /></div>
  </form>;
}

function NextStep({ steps, onSkip }: { steps: Step[]; onSkip: (id: string) => void }) {
  const s = useStudio(), step = steps[0];
  if (!step) return null;
  const run = () => {
    const card = "cardId" in step ? s.cards.find(c => c.id === step.cardId) : undefined;
    if (step.do === "add") s.editCard({ kind: step.kind });
    else if (step.do === "workshop") s.go("workshop");
    else if (!card) return;
    else if (step.do === "split") splitScene(s, card);
    else s.editCard({ ...card, ask: step.ask });
  };
  return <section className="nudge pop" key={step.id} aria-label="Next step"><Icon name="bulb" size={18} /><p className="grow"><span className="c3 t12">Next</span>{step.text}</p>
    <button className="btn sm p" disabled={step.do === "split" && !s.chapter.doc} onClick={run}>{step.action}</button>
    {steps.length > 1 && <button className="btn sm q" onClick={() => onSkip(step.id)}>Something else</button>}</section>;
}

export function StoryMap() {
  const s = useStudio(), [tab, setTab] = useState<CardKind | "all" | "canon">("all"), [drag, setDrag] = useState<Card | null>(null);
  const [fresh, setFresh] = useState<string | null>(null), [skipped, setSkipped] = useState<string[]>([]);
  const all = nextSteps(s.cards, s.links, s.chapter.doc?.sequences.flatMap(q => q.sceneId ?? []) ?? []), steps = all.filter(x => !skipped.includes(x.id));
  const shown = ORDER.filter(k => tab === "all" || tab === "canon" || k === tab);
  const drop = (over: Card) => {
    if (!drag || drag.id === over.id || drag.kind !== over.kind) return;
    const list = s.cards.filter(c => c.kind === over.kind && c.id !== drag.id), i = list.findIndex(c => c.id === over.id);
    const after = drag.sort < over.sort, before = after ? over.sort : list[i - 1]?.sort ?? over.sort - 1, next = after ? list[i + 1]?.sort ?? over.sort + 1 : over.sort;
    void s.act(() => api("PATCH", `${s.path}/cards/${drag.id}`, { sort: (before + next) / 2 }));
  };
  // The board is the place to think; the list is the same cards in tidy sections.
  const [mode, setMode] = useState<"board" | "list">("board");
  useEffect(() => { try { if (localStorage.getItem("ms-map") === "list") setMode("list"); } catch { /* keep the board */ } }, []);
  const show = (m: "board" | "list") => { setMode(m); try { localStorage.setItem("ms-map", m); } catch { /* not remembered */ } };
  const toggle = <Seg label="Story Map view" value={mode} onChange={show} options={[["board", "Board", "layout-board"], ["list", "List", "list"]]} />;
  if (mode === "board") return <div className="split">
    <div className="board-wrap">
      <Board fresh={fresh} />
      <div className="board-top board-ui">{toggle}
        {s.cards.length > 0 && <NextStep key="next" steps={steps.length ? steps : all} onSkip={id => setSkipped(steps.length > 1 ? [...skipped, id] : [])} />}</div>
    </div>
    <PartnerSide />
  </div>;
  return <div className="split">
    <main className="gp stage dots thin" aria-label="Story Map" onClick={e => { if (e.target === e.currentTarget) s.selectCard(null); }}>
      <div className="map-bar">{toggle}{s.cards.length > 0 && <><Seg label="Show" value={tab} onChange={setTab} options={[["all", "Everything"], ["canon", "Canon only"], ...CARD_KINDS.filter(k => k !== "premise" && k !== "note").map(k => [k, KIND[k].many] as const)]} />
        <span className="c2 t12">{s.cards.filter(c => c.status === "canon").length} of {s.cards.length} in canon</span></>}</div>
      {/* One jotting box for the empty map and the full one, so the cursor stays put when the first card lands. */}
      <div className={s.cards.length ? "map-tools" : "begin"}>
        {!s.cards.length && <><h2 key="h" className="t20 w6">Where does this story begin?</h2><p key="p" className="c2">Start anywhere. You can draw before the rest is written.</p>
        <div key="ways" className="begin-ways">{(["premise", "character", "scene"] as const).map(k => <button key={k} onClick={() => s.editCard({ kind: k })}><Icon name={KIND[k].icon} size={20} /><strong>{{ premise: "With an idea", character: "With a character", scene: "With a scene" }[k]}</strong><span className="c2">{KIND[k].hint}</span></button>)}</div>
        <p key="or" className="c2 begin-or">Or jot ideas down as they come. Sort them out later.</p></>}
        <Capture key="jot" onAdded={setFresh} />
        {/* When every suggestion has been passed over, start again from the top. */}
        {s.cards.length > 0 && <NextStep key="next" steps={steps.length ? steps : all} onSkip={id => setSkipped(steps.length > 1 ? [...skipped, id] : [])} />}</div>
      {s.cards.length > 0 && <div className="sections">{shown.map(kind => {
        const cards = s.cards.filter(c => c.kind === kind && (tab !== "canon" || c.status === "canon"));
        if (tab === "canon" && !cards.length) return null;
        return <section key={kind} className={"section k-" + kind + (tab === kind ? " solo" : "")} aria-label={KIND[kind].many}>
          <header><h2 className="t13 w6">{KIND[kind].many}</h2><span className="c3 t12">{!cards.length && KIND[kind].hint}</span>
            <button className="btn q sm" aria-label={`Add ${KIND[kind].name.toLowerCase()}`} onClick={() => s.editCard({ kind })}><Icon name="plus" size={14} />Add</button></header>
          <div className="cards">{cards.map(c => <CardTile key={c.id} card={c} fresh={fresh === c.id} onDrag={setDrag} onDrop={() => drop(c)} />)}</div>
        </section>; })}
        {tab === "canon" && !s.cards.some(c => c.status === "canon") && <p className="c2 pad">Nothing is canon yet. Open a card and mark it as canon once it’s settled.</p>}</div>}
    </main>
    <PartnerSide />
  </div>;
}

function CardTile({ card: c, fresh, onDrag, onDrop }: { card: Card; fresh: boolean; onDrag: (c: Card | null) => void; onDrop: () => void }) {
  const s = useStudio(), on = s.cardId === c.id, links = s.links.filter(l => l.fromId === c.id || l.toId === c.id);
  const face = c.kind === "character" || c.kind === "world" || c.kind === "style" ? s.references.filter(r => r.cardId === c.id && r.status !== "replaced").sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved"))[0] : undefined;
  const used = c.kind === "scene" && s.chapter.doc?.sequences.some(q => q.sceneId === c.id);
  return <article className={"card tile " + c.status + (on ? " on" : "") + (fresh ? " fresh" : "")} draggable onDragStart={() => onDrag(c)} onDragEnd={() => onDrag(null)} onDragOver={e => e.preventDefault()} onDrop={onDrop} onClick={() => s.selectCard(on ? null : c.id)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {face && <img src={assetUrl(face.assetId)} alt={face.label} draggable={false} />}
    <div className="tile-in"><div className="tile-top" onClick={e => e.stopPropagation()}>{c.kind === "character" && !face && <span className="mono" aria-hidden="true">{[...c.title.trim()][0]?.toUpperCase() ?? "?"}</span>}<h3><button className="tile-title" aria-label={`Open ${c.title}`} onClick={() => s.editCard(c)}>{c.title}</button></h3><Menu label={`Options for ${c.title}`} items={[
          { label: c.status === "canon" ? "Move back to ideas" : "Make canon", icon: "check", run: () => void s.act(() => api("PATCH", `${s.path}/cards/${c.id}`, { status: c.status === "canon" ? "idea" : "canon" })) },
          { label: on ? "Stop sharing with partner" : "Ask the partner about this", icon: "message", run: () => s.selectCard(on ? null : c.id) },
          { label: "Delete", icon: "trash", danger: true, run: () => { void s.act(() => api("DELETE", `${s.path}/cards/${c.id}`)).then(() => s.toast("Deleted.", { undo: () => void s.act(() => api("POST", `${s.path}/cards/${c.id}/undelete`)) })); } }]} /></div>
      <div className="lab-row"><Status canon={c.status === "canon"} />{c.secret && <span className="tag">Hidden from them</span>}{c.needsReview && <span className="tag warn">Check this</span>}</div>{c.body && <p className="c2 clamp">{c.body}</p>}
      {links.length > 0 && <ul className="links">{links.slice(0, 4).map(l => { const other = s.cards.find(x => x.id === (l.fromId === c.id ? l.toId : l.fromId)); return other && <li key={l.id} className="c3 t12"><Icon name="link" size={12} />{other.title}{l.label && `, ${l.label}`}</li>; })}</ul>}
      {c.kind === "scene" && <div className="bar" onClick={e => e.stopPropagation()}><button className="btn sm" disabled={!s.chapter.doc} onClick={() => splitScene(s, c)}>{used ? "Split again" : "Split into pictures"}</button></div>}
    </div></article>;
}
