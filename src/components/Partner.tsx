"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usd } from "../domain/budget.ts";
import { beatsToSequence, type Beat } from "../domain/plan.ts";
import { findPanel } from "../domain/strip.ts";
import type { ContextItem, Message, Proposal } from "../domain/types.ts";
import { api } from "./client.ts";
import { KIND, useStudio, type Studio } from "./studio.ts";
import { ChoosePartner, WhatIsSent } from "./PartnerSetup.tsx";
import { Icon, Menu } from "./ui.tsx";

/** What is selected right now, described the way the partner will receive it. */
export function currentContext(s: Studio): ContextItem[] {
  if (s.view === "map" || s.view === "refs") {
    const c = s.cards.find(x => x.id === s.cardId);
    return c ? [{ type: "card", id: c.id, label: c.title, detail: c.body.slice(0, 4000) }] : [];
  }
  const doc = s.chapter.doc, pick = s.selection;
  if (!doc || !pick) return [];
  if (pick.type === "sequence") { const q = doc.sequences.find(x => x.id === pick.id); return q ? [{ type: "sequence", id: q.id, label: q.title }] : []; }
  if (pick.type === "panel") {
    const f = findPanel(doc, pick.id);
    return f ? [{ type: s.region ? "region" : "panel", id: f.panel.id, label: `${f.sequence.title} · picture ${f.index + 1}${s.region ? " · marked area" : ""}`, detail: f.panel.brief || undefined }] : [];
  }
  const l = doc.sequences.flatMap(q => q.letters).find(x => x.id === pick.id);
  return l ? [{ type: "letter", id: l.id, label: `“${l.text.slice(0, 40) || "Empty text"}”`, detail: l.text }] : [];
}

export function PartnerSide() {
  const [open, setOpen] = useState(false);
  return <aside className={"gp right" + (open ? " open" : "")}><Partner fold={<button className="btn sm fold" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Talk"}</button>} /></aside>;
}
export function Partner({ fold }: { fold?: ReactNode }) {
  const s = useStudio(), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [muted, setMuted] = useState("");
  const log = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [s.messages.length, busy, s.answering]);
  const auto = currentContext(s).filter(c => c.id !== muted), context = [...auto, ...s.extra.filter(e => !auto.some(a => a.id === e.id))];

  // An answer may arrive after this page was reopened, so keep looking while one is on its way.
  const { refresh } = s, waiting = busy || s.answering, [dialog, setDialog] = useState<"choose" | "sent" | null>(null);
  useEffect(() => { if (!s.answering) return; const t = setInterval(() => void refresh().catch(() => {}), 1200); return () => clearInterval(t); }, [s.answering, refresh]);

  async function send() {
    const message = text.trim();
    input.current?.focus();
    if (!message) { setError("Write a message before sending."); return; }
    await post({ text: message, context });
  }
  async function post(body: { text: string; context: ContextItem[]; again?: boolean; offline?: boolean }) {
    setBusy(true); setError("");
    // The key makes a double click or a repeated request count once.
    const sent = api("POST", s.path + "/messages", { ...body, key: crypto.randomUUID() }), early = setTimeout(() => void s.refresh().catch(() => {}), 150);
    if (!body.again) setText("");
    try { await sent; await s.refresh(); }
    catch (e) { setError((e as Error).message); if (!body.again) setText(t => t || body.text); }
    clearTimeout(early); setBusy(false);
  }
  function again(offline: boolean) {
    const mine = s.messages.findLast(m => m.role === "you");
    if (mine) void post({ text: mine.text, context: mine.context, again: true, offline });
  }
  const mark = (m: Message, p: Proposal, state: Proposal["state"]) => api("PATCH", `${s.path}/messages/${m.id}/${p.id}`, { state });
  async function accept(m: Message, p: Proposal) {
    if (p.type === "card") {
      if (await s.act(async () => { await api("POST", s.path + "/cards", { kind: p.kind, title: p.title, body: p.body, source: "partner" }); await mark(m, p, "accepted"); })) s.toast(`Added to ${KIND[p.kind].many} as an idea.`);
      return;
    }
    if (p.type === "revise") {
      if (await s.act(async () => { await api("PATCH", `${s.path}/cards/${p.cardId}`, { title: p.title, body: p.body }); await mark(m, p, "accepted"); })) s.toast(`Changed ${p.title}. The earlier text is in its history.`);
      return;
    }
    if (!s.chapter.doc) return;
    const seq = beatsToSequence(p.beats, p.title, p.sceneId);
    s.chapter.commit(d => ({ ...d, sequences: [...d.sequences, seq] }));
    s.go("workshop"); s.select({ type: "sequence", id: seq.id });
    await s.act(() => mark(m, p, "accepted"));
    s.toast(`Added ${p.beats.length} pictures to the chapter.`);
  }
  return <section className="partner" aria-label="Creative partner">
    <header className="panel-head"><span className="ai-dot" aria-hidden="true" /><h2 className="cut">Creative partner</h2><button className="btn sm who" aria-label={`Change partner. Now ${s.partner.name}`} onClick={() => setDialog("choose")}><span className="cut">{s.partner.name}</span><Icon name="chevron-down" size={12} /></button>{fold}</header>
    <div className="log thin" role="log" aria-label="Messages" ref={log} tabIndex={0}>
      {!s.messages.length && <p className="c2">{s.partner.offline ? "Tell me about a character, a place or a moment and I’ll file it for you. Ask me to split a scene into pictures when you’re ready." : "Talk to me about your story. I can suggest characters, scenes and changes, and lay a scene out as pictures. Nothing is added until you say so."}</p>}
      {s.messages.map((m, n) => <article key={m.id} className={m.role}>
        <p>{m.meta?.problem && <Icon name="alert-triangle" size={14} />} {m.text}</p>{m.meta?.problem?.held && <p className="c2 t12">It may still be charged, so its cost stays on hold. You can settle it on the usage page.</p>}
        {m.meta?.problem && n === s.messages.length - 1 && !waiting && <div className="bar wrap"><button className="btn sm" onClick={() => again(false)}>{m.meta.problem.held ? "Send again (a second charge)" : "Try again"}</button><button className="btn sm" onClick={() => again(true)}>Use the offline helper</button></div>}{m.context.length > 0 && <small className="c3">About {m.context.map(c => c.label).join(", ")}</small>}
        {m.proposals.map(p => <div key={p.id} className={"proposal " + p.state}>
          <span className="lab-row"><span className="tag">{p.type === "card" ? KIND[p.kind].name : p.type === "revise" ? "Change" : "Picture sequence"}</span><strong>{p.title}</strong></span>
          {p.type === "revise" && p.state === "open" && <details><summary>What it says now</summary><p className="c2">{s.cards.find(c => c.id === p.cardId)?.body ?? "This card was deleted."}</p></details>}
          {p.type !== "sequence" ? <p className="c2 full">{p.body}</p> : <Beats beats={p.beats} />}
          {p.state === "open" ? <div className="bar wrap"><button className={"btn sm" + (n === s.messages.length - 1 ? " p" : "")} onClick={() => void accept(m, p)}>{p.type === "card" ? "Keep" : p.type === "revise" ? "Apply change" : "Add to chapter"}</button>
            {p.type === "card" && <button className="btn sm" onClick={() => s.editCard({ kind: p.kind, title: p.title, body: p.body, source: "partner", onSaved: () => void s.act(() => mark(m, p, "accepted")) })}>Change</button>}
            <button className="btn sm q" onClick={() => void s.act(() => mark(m, p, "dismissed"))}>Dismiss</button></div>
            : <span className="c3 t12">{p.state === "accepted" ? "Kept" : "Dismissed"} <button className="linkish" onClick={() => void s.act(() => mark(m, p, "open"))}>{p.state === "accepted" ? "Use again" : "Bring back"}</button></span>}
        </div>)}
        {m.meta?.notes?.map(x => <small key={x} className="c3">{x}</small>)}
        {m.meta?.via && m.meta.via.ms > 0 && <small className="c3">{m.meta.via.name}, {(m.meta.via.ms / 1000).toFixed(1)} s{m.meta.via.cost ? `, ${usd(m.meta.via.cost)}` : m.meta.via.cost === null ? ", cost not reported" : ""}</small>}
      </article>)}
      {waiting && <div className="bar"><p className="c2 grow" role="status">{s.partner.offline ? "Thinking…" : "Thinking… This can take up to a minute."}</p>{!s.partner.offline && <button className="btn sm q" onClick={() => void s.act(() => api("POST", s.path + "/messages/stop"))}>Stop</button>}</div>}
    </div>
    <form className="composer" onSubmit={e => { e.preventDefault(); if (!waiting) void send(); }}>
      {error && <p role="alert" className="bad-text">{error}</p>}
      <ul className="chips" aria-label="Shared with the partner">{context.map(c => <li key={c.id} className="chip g1"><Icon name={c.type === "region" ? "marquee-2" : c.type === "card" ? "book-2" : "photo"} size={13} /><span className="cut">{c.label}</span>
        <button type="button" aria-label={`Don’t share ${c.label}`} onClick={() => auto.includes(c) ? setMuted(c.id) : s.setExtra(s.extra.filter(x => x.id !== c.id))}><Icon name="x" size={12} /></button></li>)}
        {!context.length && <li className="c3 t12">Nothing selected. Related cards are found for you.</li>}</ul>
      <textarea ref={input} aria-label="Message" rows={2} maxLength={20000} value={text} placeholder="Describe an idea or ask for a change" onChange={e => { setText(e.target.value); setError(""); }}
        onKeyDown={e => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!waiting) void send(); } }} />
      <div className="bar"><Menu label="Add context" icon="plus" up items={s.cards.length ? s.cards.slice(0, 40).map(c => ({ label: c.title, icon: KIND[c.kind].icon, disabled: context.some(x => x.id === c.id),
        run: () => { setMuted(""); s.setExtra([...s.extra, { type: "card", id: c.id, label: c.title, detail: c.body.slice(0, 4000) }]); } })) : [{ label: "No story cards yet", disabled: true, run: () => {} }]} />
        <button type="button" className="btn q sm word" title="See what’s sent" onClick={() => setDialog("sent")}><Icon name="eye" />See what’s sent</button><span className="grow" /><button className="btn p ic" aria-label="Send message" disabled={waiting}><Icon name="arrow-up" /></button></div>
    </form>
    {dialog === "choose" && <ChoosePartner onClose={() => setDialog(null)} />}{dialog === "sent" && <WhatIsSent text={text} context={context} onClose={() => setDialog(null)} />}
  </section>;
}
export const Beats = ({ beats }: { beats: Beat[] }) => <ol>{beats.map((b, i) => <li key={i}>{b.brief}{b.says.map((t, n) => <em key={n}> “{t.text}”</em>)}</li>)}</ol>;
