"use client";
import { useEffect, useState } from "react";
import { usd } from "../domain/budget.ts";
import type { ContextItem } from "../domain/types.ts";
import { api } from "./client.ts";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Modal } from "./ui.tsx";

export function ChoosePartner({ onClose }: { onClose: () => void }) {
  const s = useStudio(), [id, setId] = useState(s.project.partnerId), [busy, setBusy] = useState(false), pick = s.partners.find(p => p.id === id) ?? s.partners[0];
  const allowed = !pick.paid || s.project.allowed.includes(pick.id), ready = !pick.blocked;
  async function use() {
    setBusy(true);
    const done = await s.act(async () => { await api("PATCH", s.path, { partnerId: pick.id, ...(pick.paid ? { allow: true } : {}) }); return true; });
    setBusy(false);
    if (done) { onClose(); s.toast(`${pick.name} will answer in this project.`); }
  }
  const revoke = () => void s.act(() => api("PATCH", s.path, { partnerId: "simulated", allow: false, revoke: pick.id })).then(() => { setId("simulated"); s.toast(`${pick.company} can no longer read this project.`); });
  return <Modal title="Who answers in this project" onClose={onClose}>
    <fieldset><legend className="sr">Partner</legend><div className="choices">{s.partners.map(p => <label key={p.id} className="choice"><input type="radio" name="partner" checked={p.id === pick.id} onChange={() => setId(p.id)} />
      <span className="grow"><strong>{p.name}</strong><span className="c2 t12">{p.offline ? "Simple rules on this computer. Free, and nothing is sent." : p.paid ? `${p.company}. Paid for each message.` : p.terms}</span></span>
      {p.blocked ? <span className="tag dash">{p.blocked}</span> : p.id === s.project.partnerId && <span className="tag">In use</span>}</label>)}</div></fieldset>
    {pick.paid && !ready && <div className="notice quiet"><p>To use {pick.name}, add its key and your spending limits to the <strong>.env.local</strong> file on this computer, then restart the app. The README shows each line. Never paste a key into this app or a chat.</p></div>}
    {pick.paid && ready && <div className="scene-text"><p><strong>Each message you send goes to {pick.company}</strong> along with related story cards and recent conversation from this project. Artwork is not sent.</p><p className="c2">{pick.terms}</p><p className="c2">Every message is checked against your spending limits first. “See what’s sent” shows the exact words.</p></div>}
    <div className="bar end">{pick.paid && allowed && <button className="btn q" onClick={revoke}>Stop sharing with {pick.company}</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn p" disabled={busy || !ready || pick.id === s.project.partnerId} onClick={() => void use()}>{pick.paid && !allowed ? `Allow and use ${pick.name}` : `Use ${pick.name}`}</button></div>
  </Modal>;
}

type Preview = { cards: { ref: string; id: string; title: string; kind: keyof typeof KIND; status: string; secret: boolean; why: string }[]; left: { title: string; why: string }[]; turns: number; task: string; set: string; hash: string; words: string; ceiling: number | null };
export function WhatIsSent({ text, context, onClose }: { text: string; context: ContextItem[]; onClose: () => void }) {
  const s = useStudio(), [data, setData] = useState<Preview | null>(null), [error, setError] = useState("");
  useEffect(() => { let on = true; api<Preview>("POST", s.path + "/preview", { text, context }).then(d => on && setData(d), e => on && setError(e.message)); return () => { on = false; }; }, [s.path, text, context]);
  return <Modal title="What’s sent with your next message" onClose={onClose} wide>
    {s.partner.offline && <p className="notice quiet">The offline helper keeps everything on this computer. This is what a connected partner would receive.</p>}
    {error && <p role="alert" className="bad-text">{error}</p>}{!data ? !error && <p className="c2" role="status">Working it out…</p> : <>
      {!text.trim() && <p className="c2">Write a message first to see which cards it brings in.</p>}
      <section className="sub"><h3 className="t13 w6">{data.cards.length === 1 ? "1 story card" : `${data.cards.length} story cards`}{data.turns > 0 && ` and ${data.turns} recent ${data.turns === 1 ? "message" : "messages"}`}</h3>
        <ul className="link-list">{data.cards.map(c => <li key={c.id}><span><Icon name={KIND[c.kind].icon} size={14} /> {c.title}</span><span className="c2 t12">{[c.why, c.status === "canon" ? "canon" : "idea", c.secret && "hidden from the main character"].filter(Boolean).join(", ")}</span></li>)}</ul>
        {data.left.length > 0 && <details><summary>Left out: {data.left.length}</summary><ul className="link-list">{data.left.map((c, i) => <li key={i}><span>{c.title}</span><span className="c2 t12">{c.why}</span></li>)}</ul></details>}</section>
      <section className="sub"><h3 className="t13 w6">Creative instructions</h3><p className="c2">Set “{data.set}”, guidance for {data.task}, version {data.hash}.</p>
        <details><summary>Read every word</summary><pre className="thin wrap">{data.words}</pre></details></section>
      {data.ceiling !== null && data.ceiling > 0 && <p className="c2">This message can cost at most {usd(data.ceiling)}. The usual cost is much lower.</p>}</>}
  </Modal>;
}
