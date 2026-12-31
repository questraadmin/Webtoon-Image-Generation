"use client";
import { useState } from "react";
import { LOOKS } from "../domain/looks.ts";
import type { Reference } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { Library } from "./Library.tsx";
import { PartnerSide } from "./Partner.tsx";
import { References } from "./References.tsx";
import { useStudio, type Studio } from "./studio.ts";
import { Icon, Menu, pickFiles, Seg } from "./ui.tsx";

/** The creator's own lead, in their own place. Changes with them, so the address does too. */
export function lookUrl(s: Studio, id: string) {
  const lead = s.cards.find(c => c.kind === "character" && c.profile.values.part === "lead") ?? s.cards.find(c => c.kind === "character"), place = s.cards.find(c => c.kind === "place");
  return `/api${s.path}/looks/${id}?${lead?.rev ?? 0}.${place?.rev ?? 0}.${s.project.look.palette.join("").replaceAll("#", "")}`;
}
export function Look() {
  const [tab, setTab] = useState<"look" | "refs" | "library">("look");
  return <div className="split"><main className="gp stage thin" aria-label="Look"><div className="page-in">
    <header><div><h2 className="t20 w6">Look</h2><p className="c2">{{ look: "The same moment, drawn six ways. Changing this is free, and nothing already drawn is touched.", refs: "Pictures that show what someone or somewhere looks like.", library: "References the whole studio can use, in every project." }[tab]}</p></div>
      <Seg label="Look sections" value={tab} onChange={setTab} options={[["look", "Style"], ["refs", "References"], ["library", "Library"]]} /></header>
    {tab === "look" && <Style />}{tab === "refs" && <References />}{tab === "library" && <Library />}
  </div></main><PartnerSide /></div>;
}
type Reading = { lookId: string; palette: string[]; summary: string };
function Style() {
  const s = useStudio(), { look } = s.project, [note, setNote] = useState(look.note), [reading, setReading] = useState<Reading | null>(null), [busy, setBusy] = useState(false);
  const board = s.references.filter(r => (r.cardId === null || r.role === "art style") && r.status !== "replaced"), save = (change: object) => s.act(() => api("PATCH", s.path, { look: change }));
  const add = async () => { for (const a of await s.addArtwork(await pickFiles(true))) await s.act(() => api("POST", s.path + "/refs", { assetId: a.id, cardId: null, role: "art style", label: a.name.replace(/\.\w+$/, "") })); };
  async function read() { setBusy(true); setReading(await s.act(() => api<Reading>("POST", s.path + "/look/read", { refIds: board.map(r => r.id) })) ?? null); setBusy(false); }
  return <><section aria-label="Styles"><div className="looks6">{LOOKS.map(l => <button key={l.id} className="look-card" aria-pressed={look.id === l.id} onClick={() => void save({ id: l.id })}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={lookUrl(s, l.id)} alt="" /><span><strong>{l.name}</strong><span className="c2 t12">{l.line}</span></span></button>)}</div></section>
    <section aria-label="Moodboard"><header><h3 className="t16 w6 grow">Moodboard</h3>{board.length > 0 && <button className="btn sm ai" disabled={busy} onClick={() => void read()}><Icon name="sparkles" />{busy ? "Reading…" : "Read my moodboard"}</button>}<button className="btn sm" onClick={() => void add()}><Icon name="upload" />Add pictures</button></header>
      {reading && <div className="read-look" role="status"><div className="palette" aria-label="Colours found">{reading.palette.map(c => <i key={c} title={c} style={{ background: c }} />)}</div><p className="grow">{reading.summary}<span className="c3 t12 block">Simulated: this reads colours, not drawing style.</span></p>
        <button className="btn p" onClick={() => void save({ id: reading.lookId, palette: reading.palette }).then(() => { setReading(null); s.toast("New drawings will lean on these colours."); })}>Use this</button><button className="btn q" onClick={() => setReading(null)}>No thanks</button></div>}
      {!reading && look.palette.length > 0 && <div className="read-look"><div className="palette" aria-label="Colours in use">{look.palette.map(c => <i key={c} title={c} style={{ background: c }} />)}</div><p className="c2 grow">Colours from your moodboard</p><button className="btn sm q" onClick={() => void save({ palette: [] })}>Stop using them</button></div>}
      {board.length ? <div className="board" style={{ marginTop: 14 }}>{board.map(r => <Pin key={r.id} r={r} />)}</div> : <p className="c2">Add pictures that feel like this story, and say what you like about each one. Only add what you’re allowed to use.</p>}</section>
    <section><label className="field">Anything else about how it should look<textarea className="inp" rows={3} maxLength={1000} placeholder="Lots of empty sky. Never cute." value={note} onChange={e => setNote(e.target.value)} onBlur={() => { if (note !== look.note) void save({ note }); }} /></label></section></>;
}
function Pin({ r }: { r: Reference }) {
  const s = useStudio(), [note, setNote] = useState(r.note);
  return <div className="pin">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={assetUrl(r.assetId)} alt={r.label} /><div className="bar" style={{ paddingRight: 6 }}><input className="inp grow" aria-label={`What do you like about ${r.label}?`} placeholder="What do you like about it?" maxLength={500} value={note} onChange={e => setNote(e.target.value)} onBlur={() => { if (note !== r.note) void s.act(() => api("PATCH", `${s.path}/refs/${r.id}`, { note })); }} />
      <Menu label={`Options for ${r.label}`} items={[{ label: "Take off the board", icon: "trash", danger: true, run: () => void s.act(() => api("DELETE", `${s.path}/refs/${r.id}`)) }]} /></div></div>;
}
