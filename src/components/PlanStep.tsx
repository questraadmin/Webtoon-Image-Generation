"use client";
import { useState } from "react";
import { asks, nextQuestion, planProgress, QUESTIONS, type Plan, type PlanKey } from "../domain/planning.ts";
import { api } from "./client.ts";
import type { Toast } from "./ui.tsx";
import { Icon } from "./ui.tsx";

const ICONS: Record<string, string> = { "face-1": "mood-smile", "face-2": "mood-happy", "face-3": "eye", "want-1": "search", "want-2": "shield", "want-3": "trophy",
  "place-1": "home", "place-2": "building-skyscraper", "place-3": "planet", "trouble-1": "swords", "trouble-2": "lock", "trouble-3": "hourglass" };
/** A small drawn preview, so a choice can be picked by looking: a page layout, an art treatment, or a plain symbol. */
function Art({ name }: { name: string }) {
  if (name.startsWith("open-")) return <span className={"art lay " + name} aria-hidden="true"><i /><i /><i /></span>;
  if (name.startsWith("look-")) return <span className={"art look " + name} aria-hidden="true"><i /></span>;
  return <span className="art" aria-hidden="true"><Icon name={ICONS[name] ?? "sparkles"} size={20} /></span>;
}

/** Before anything is built the partner asks about what the idea leaves open, one question at a time, and the plan fills in beside it. */
export function PlanStep({ path, plan, refresh, toast }: { path: string; plan: Plan; refresh: () => Promise<void>; toast: (text: string, more?: Omit<Toast, "text">) => void }) {
  const [at, setAt] = useState<PlanKey | null>(null), [own, setOwn] = useState(""), [busy, setBusy] = useState(false);
  const needed = asks(plan.idea), q = (at ? QUESTIONS.find(x => x.key === at) : null) ?? nextQuestion(plan), { total, done } = planProgress(plan);
  const run = async (work: () => Promise<unknown>) => { setBusy(true); try { await work(); setAt(null); setOwn(""); await refresh(); } catch (e) { toast((e as Error).message, { bad: true }); } finally { setBusy(false); } };
  const answer = (key: PlanKey, body: object) => run(() => api("PATCH", path + "/plan", { key, ...body }));
  const build = (skip: boolean) => run(() => api("POST", path + "/plan/build", { skip }));
  const number = q ? needed.indexOf(q.key) + 1 : total;
  return <div className="plan-room">
    <main className="gp plan-sheet thin" aria-label="Story plan">
      <header><h2 className="t16 w6">Story plan</h2><p className="c2">It fills in as you answer. Nothing is built until you say so. Click any part to change it.</p></header>
      <ul className="plan-parts">
        <li className="plan-part done wide"><span className="kicker"><Icon name="check" size={12} />Your idea</span><p>{plan.idea}</p></li>
        {QUESTIONS.map(x => { const value = plan.answers[x.key], asked = needed.includes(x.key), now = q?.key === x.key;
          const state = value !== undefined ? "done" : !asked ? "covered" : now ? "now" : plan.skipped.includes(x.key) ? "later" : "todo";
          const note = { done: "", covered: "Already in your idea", now: "Answering now", later: "Left for later", todo: "To do" }[state];
          return <li key={x.key}><button className={"plan-part " + state} disabled={busy} aria-current={now ? "step" : undefined} onClick={() => { setAt(x.key); setOwn(value ?? ""); }}>
            <span className="kicker">{state === "done" && <Icon name="check" size={12} />}{x.section}{note && <span className="c3"> · {note}</span>}</span>
            <p>{value ?? (state === "covered" ? "Taken from what you wrote. Click to add more." : x.ask)}</p></button></li>; })}
      </ul>
      <footer className="c2 t12">{total ? `Your idea left ${total} ${total === 1 ? "thing" : "things"} open. A longer idea means fewer questions.` : "Your idea already covers everything I would ask."}</footer>
    </main>
    <aside className="gp plan-partner" aria-label="Creative partner">
      <header className="panel-head"><span className="ai-dot" aria-hidden="true" /><h2 className="cut">Creative partner</h2></header>
      <div className="plan-talk thin">
        <p className="me">{plan.idea}</p>
        {q ? <>
          <div className="say"><p>{done ? "Got it." : total > 1 ? `Good start. I have the idea. ${total} things to settle before we build.` : "Good start. One thing to settle before we build."}</p>
            {needed.includes(q.key) && <><span className="c3 t12">Question {number} of {total}</span><span className="meter" aria-hidden="true"><i style={{ width: `${(number - 1) / total * 100}%` }} /></span></>}</div>
          <h3 className="say ask" id="plan-ask">{q.ask}</h3>
          <div className="choices" role="group" aria-labelledby="plan-ask">{q.choices.map(c => { const value = `${c.label}. ${c.line}.`;
            return <button key={c.label} className={"choice" + (plan.answers[q.key] === value ? " on" : "")} disabled={busy} onClick={() => void answer(q.key, { answer: value })}>
              <Art name={c.art} /><span><strong>{c.label}</strong><span className="c2">{c.line}</span></span></button>; })}</div>
          <form className="own" onSubmit={e => { e.preventDefault(); if (own.trim()) void answer(q.key, { answer: own }); }}>
            <input className="inp" aria-label={q.own} placeholder={q.own + "…"} maxLength={600} value={own} onChange={e => setOwn(e.target.value)} />
            <button className="btn sm p" disabled={busy || !own.trim()}>Use this</button></form>
          <div className="bar wrap"><button className="btn sm" disabled={busy} onClick={() => void answer(q.key, { skip: true })}>Skip for now</button>
            <button className="btn sm" disabled={busy} onClick={() => void answer(q.key, { answer: `${q.choices[0].label}. ${q.choices[0].line}.` })}>You decide</button></div>
        </> : <>
          <div className="say"><p>That is everything I need.</p><ul className="chips">{QUESTIONS.filter(x => plan.answers[x.key] !== undefined || !needed.includes(x.key)).map(x => <li key={x.key} className="tag canon"><Icon name="check" size={12} />{x.section}</li>)}</ul></div>
          <div className="say"><h3>Ready to see it unfold?</h3><p className="c2">I will lay your answers out as cards on the board. Nothing is final. You can change any of it.</p></div>
          <button className="btn sun unfold" disabled={busy} onClick={() => void build(false)}>{busy ? "Building…" : "See it unfold"}</button>
          <p className="c3 t12">To change an answer first, click that part of the plan.</p>
        </>}
      </div>
      <footer><button className="btn q sm" disabled={busy} onClick={() => void build(true)}><Icon name="player-skip-forward" />Skip the questions</button></footer>
    </aside>
  </div>;
}
