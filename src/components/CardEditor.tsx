"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { beatsToSequence, planBeats } from "../domain/plan.ts";
import { askInBody, nextSpark, SPARKS } from "../domain/sparks.ts";
import { CARD_KINDS, type Card, type CardKind, type CardVersion } from "../domain/types.ts";
import { api, when } from "./client.ts";
import { RefStrip } from "./References.tsx";
import { StripView } from "./StripView.tsx";
import { KIND, useStudio, type Studio } from "./studio.ts";
import { Icon, Modal, Seg } from "./ui.tsx";

const NAMING: Record<CardKind, string> = { premise: "A label, such as Premise", character: "Their name", scene: "A name for this moment", world: "The name of the place, group or rule",
  arc: "A name for this stretch of story", style: "A name for this look", note: "A few words" };

export function CardEditor({ start, onClose }: { start: Parameters<Studio["editCard"]>[0]; onClose: () => void }) {
  const s = useStudio(), old = "id" in start ? start as Card : null, live = old ? s.cards.find(c => c.id === old.id) ?? old : null;
  // A card opened with a question starts with it written in. That alone is not an unsaved change.
  const [opened] = useState(() => start.ask ? askInBody(start.body ?? "", start.ask) : start.body ?? "");
  const [title, setTitle] = useState(start.title ?? ""), [body, setBody] = useState(opened), [kind, setKind] = useState<CardKind>(start.kind);
  const [at, setAt] = useState(() => s.cards.filter(c => c.kind === start.kind).length % SPARKS[start.kind].length), writing = useRef<HTMLTextAreaElement>(null), toEnd = useRef(false);
  const question = SPARKS[kind][at % SPARKS[kind].length];
  function answer() {
    const next = askInBody(body, question);
    setBody(next); setAt(nextSpark(kind, at % SPARKS[kind].length));
    // Move to the writing at once, so the next key typed is part of the answer.
    toEnd.current = true; writing.current?.focus();
  }
  useEffect(() => { const box = writing.current; if (!toEnd.current || !box) return; toEnd.current = false; box.setSelectionRange(box.value.length, box.value.length); box.scrollTop = box.scrollHeight; }, [body]);
  const beats = useMemo(() => kind === "scene" ? planBeats(body) : [], [kind, body]);
  const preview = useMemo(() => beats.length ? beatsToSequence(beats, "", null) : null, [beats]);
  const words = body.trim() ? body.trim().split(/\s+/).length : 0, lines = beats.reduce((n, b) => n + b.says.length, 0);
  const [secret, setSecret] = useState(old?.secret ?? false), [status, setStatus] = useState(old?.status ?? "idea"), [error, setError] = useState(""), [versions, setVersions] = useState<CardVersion[] | null>(null);
  const [to, setTo] = useState(""), [label, setLabel] = useState("");
  const dirty = title !== (old?.title ?? "") || (body !== opened && body !== (old?.body ?? "")) || kind !== start.kind || status !== (old?.status ?? "idea") || secret !== (old?.secret ?? false);
  async function save() {
    try {
      if (old) await api("PATCH", `${s.path}/cards/${old.id}`, { title, body, kind, status, secret, rev: old.rev, ...(live?.needsReview ? { needsReview: false } : {}) });
      else { await api("POST", s.path + "/cards", { title, body, kind, status, secret, source: "source" in start ? start.source : "you" }); if ("onSaved" in start) start.onSaved?.(); }
      await s.refresh(); onClose();
      if (old?.status === "canon" && (title !== old.title || body !== old.body)) s.toast("Canon updated. Scenes linked to it are marked to check.");
    } catch (e) { setError((e as Error).message); }
  }
  const [leaving, setLeaving] = useState(false), close = () => { if (dirty) setLeaving(true); else onClose(); };
  const links = old ? s.links.filter(l => l.fromId === old.id || l.toId === old.id) : [], others = s.cards.filter(c => c.id !== old?.id && !links.some(l => l.fromId === c.id || l.toId === c.id));
  return <Modal title={old ? KIND[kind].name : `New ${KIND[kind].name.toLowerCase()}`} onClose={close} wide><div className="card-desk"><div className="stack desk-main">
    <form className="stack" onSubmit={e => { e.preventDefault(); void save(); }}>
      {live?.needsReview && <p className="notice">Something this scene relies on has changed. Check the scene, then save.<button type="button" className="btn sm" onClick={() => void s.act(() => api("PATCH", `${s.path}/cards/${live.id}`, { needsReview: false }))}>It’s still right</button></p>}
      <label className="field">Title<input className="inp desk-title" autoFocus maxLength={200} placeholder={NAMING[kind]} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="field">{KIND[kind].hint}<textarea ref={writing} className="inp desk-writing" rows={kind === "scene" ? 12 : 8} maxLength={40000} value={body} onChange={e => setBody(e.target.value)} /></label>
      <p className="c3 t12 desk-count">{words === 1 ? "1 word" : `${words} words`}{kind === "scene" && beats.length > 0 && ` · ${beats.length === 1 ? "1 picture" : `${beats.length} pictures`}${lines ? ` · ${lines === 1 ? "1 line" : `${lines} lines`} of dialogue` : ""}`}</p>
      <div className="bar wrap"><Seg label="Status" value={status} onChange={setStatus} options={[["idea", "Idea"], ["canon", "Canon"]]} />
        <label className="field inline">Type<select className="inp" value={kind} onChange={e => setKind(e.target.value as CardKind)}>{CARD_KINDS.map(k => <option key={k} value={k}>{KIND[k].name}</option>)}</select></label></div>
      <label className="check"><input type="checkbox" checked={secret} onChange={e => setSecret(e.target.checked)} /><span>The main character doesn’t know this yet<span className="t12 c2">The partner is told to keep it hidden from them.</span></span></label>
      {error && <p role="alert" className="bad-text">{error}</p>}
      {leaving && <div className="notice" role="alert">You have unsaved changes.<button type="button" className="btn sm" onClick={() => setLeaving(false)}>Keep editing</button><button type="button" className="btn sm danger" onClick={onClose}>Close without saving</button></div>}
      <div className="bar end"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn p" disabled={!title.trim() && !body.trim()}>Save</button></div>
    </form>
    {old && <><section className="sub"><h3 className="t13 w6">Connections</h3>
      <ul className="link-list">{links.map(l => { const o = s.cards.find(c => c.id === (l.fromId === old.id ? l.toId : l.fromId)); return o && <li key={l.id}><span>{o.title}{l.label && <span className="c2">, {l.label}</span>}</span>
        <button className="btn q ic sm" aria-label={`Remove connection to ${o.title}`} onClick={() => void s.act(() => api("DELETE", `${s.path}/links/${l.id}`))}><Icon name="x" size={14} /></button></li>; })}</ul>
      {others.length > 0 ? <form className="bar wrap" onSubmit={e => { e.preventDefault(); if (to) void s.act(() => api("POST", s.path + "/links", { fromId: old.id, toId: to, label })).then(() => { setTo(""); setLabel(""); }); }}>
        <select className="inp" aria-label="Connect to" value={to} onChange={e => setTo(e.target.value)}><option value="">Connect to…</option>{others.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        <input className="inp grow" aria-label="Relationship" placeholder="Relationship, such as rivals" maxLength={100} value={label} onChange={e => setLabel(e.target.value)} /><button className="btn" disabled={!to}>Connect</button></form>
        : !links.length && <p className="c2">Add another card to connect this one to it.</p>}</section>
      {kind !== "scene" && kind !== "premise" && <section className="sub"><h3 className="t13 w6">Reference pictures</h3><RefStrip cardId={old.id} /></section>}
      <section className="sub"><h3 className="t13 w6">History</h3>{!versions ? <button className="btn sm" onClick={() => void api<CardVersion[]>("GET", `${s.path}/cards/${old.id}/versions`).then(setVersions, e => setError(e.message))}><Icon name="history" />Show earlier versions</button>
        : <ul className="history">{versions.map(v => <li key={v.rev}><span><strong>{v.title}</strong> <span className="c3 t12">{v.status === "canon" ? "Canon" : "Idea"} · {when(v.at)}</span><span className="c2 clamp">{v.body}</span></span>
          {v.rev === live?.rev ? <span className="tag">Current</span> : <button className="btn sm" onClick={() => { setTitle(v.title); setBody(v.body); setStatus(v.status); }}>Bring back</button>}</li>)}</ul>}</section></>}
    </div>
    <aside className="desk-side" aria-label="Ideas for this card">
      <section className="spark"><h3 className="t12 c3">Stuck? Answer a question</h3>
        <p className="spark-q" aria-live="polite">{question}</p>
        <div className="bar wrap"><button type="button" className="btn sm p" onClick={answer}><Icon name="pencil" size={14} />Answer this</button>
          <button type="button" className="btn sm" onClick={() => setAt(nextSpark(kind, at % SPARKS[kind].length))}><Icon name="arrows-shuffle" size={14} />Another</button></div></section>
      {kind === "scene" && <section className="scene-preview" aria-label="Scene as pictures"><h3 className="t12 c3">As pictures</h3>
        <div className="scene-preview-scroll thin" tabIndex={0} aria-label="Preview panels">{preview ? <StripView strip={{ v: 1, sequences: [preview] }} assets={[]} scale={.22} notes />
          : <p className="c2 t12">Write one line for each picture. Put spoken words in quotes. They appear here as you type.</p>}</div></section>}
    </aside></div>
  </Modal>;
}
