"use client";
import { useEffect, useRef, useState } from "react";
import { colorOf, describe, GROUPS, SLOTS, slotTarget, type CastKind, type Field, type Profile, type Slot } from "../domain/cast.ts";
import { LOOKS } from "../domain/looks.ts";
import type { Card, Take } from "../domain/types.ts";
import { sketchUrl } from "./Cast.tsx";
import { api, assetUrl } from "./client.ts";
import { RefStrip } from "./References.tsx";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Modal, Seg, usePhone } from "./ui.tsx";

/** Choose how someone looks, draw their sheet, and keep the pictures every later drawing will follow. */
export function Builder({ card, onClose }: { card: Card; onClose: () => void }) {
  const s = useStudio(), phone = usePhone(), kind = card.kind as CastKind, groups = GROUPS[kind], sheet = SLOTS[kind], all = [...sheet.main, ...sheet.more];
  const [title, setTitle] = useState(card.title), [body, setBody] = useState(card.body), [p, setP] = useState<Profile>(card.profile), [group, setGroup] = useState(phone ? groups[0].id : "words"), [say, setSay] = useState(""), [heard, setHeard] = useState("");
  const has = (slot: Slot) => s.references.some(r => r.cardId === card.id && r.slot === slot.id && r.status === "approved") || s.drawing.takes.some(t => t.panelId === slotTarget(card.id, slot.id));
  const [tab, setTab] = useState<"design" | "sheet">(() => all.some(has) ? "sheet" : "design"), [busy, setBusy] = useState(false);
  const they = p.values.shape === "woman" ? "her" : p.values.shape === "man" ? "him" : kind === "character" ? "them" : "it";
  const dirty = title.trim() !== card.title || body !== card.body || JSON.stringify(p) !== JSON.stringify(card.profile);
  async function save() {
    if (!dirty) return true;
    return !!await s.act(async () => { await api("PATCH", `${s.path}/cards/${card.id}`, { title: title.trim() || card.title, body, profile: p }); return true; });
  }
  const close = async () => { if (await save()) onClose(); };
  async function draw(slots: string[]) {
    setBusy(true);
    if (await save()) { setTab("sheet"); await s.act(() => api("POST", `${s.path}/cards/${card.id}/draw`, { slots })); await s.refreshDrawing(); }
    setBusy(false);
  }
  const set = (id: string, v: string) => { setP(o => ({ ...o, values: { ...o.values, [id]: v } })); setHeard(""); };
  const lock = (id: string) => setP(o => ({ ...o, locked: o.locked.includes(id) ? o.locked.filter(x => x !== id) : [...o.locked, id] }));
  async function tell() {
    if (!say.trim()) return;
    try {
      const r = await api<{ values: Profile["values"]; changed: string[]; kept: string[] }>("POST", `${s.path}/cards/${card.id}/say`, { text: say, profile: p });
      setP(o => ({ ...o, values: r.values })); if (r.changed.length) setSay("");
      setHeard([r.changed.length ? `Changed: ${r.changed.join(", ").toLowerCase()}.` : "", r.kept.length ? `Kept, because it’s locked: ${r.kept.join(", ").toLowerCase()}.` : ""].filter(Boolean).join(" ") || "I couldn’t match that to a choice. Try “black hair” or “add a hat”.");
    } catch (e) { setHeard((e as Error).message); }
  }
  function surprise() {
    const next = { ...p.values };
    for (const f of groups.filter(g => ["hair", "face", "clothes", "basics"].includes(g.id)).flatMap(g => g.fields)) if (f.options && f.type !== "many" && !p.locked.includes(f.id) && !["part", "shape", "age"].includes(f.id)) next[f.id] = f.options[Math.floor(Math.random() * f.options.length)].id;
    setP({ ...p, values: next });
  }
  const jobs = s.drawing.jobs, takesOf = (slot: Slot) => s.drawing.takes.filter(t => t.panelId === slotTarget(card.id, slot.id) && t.assetId && t.status !== "rejected"), kept = (slot: Slot) => s.references.find(r => r.cardId === card.id && r.slot === slot.id && r.status === "approved");
  const fresh = all.flatMap(slot => { const t = newest(takesOf(slot)); return t && kept(slot)?.assetId !== t.assetId ? [t] : []; }), drawing = all.some(slot => jobs.some(j => j.panelId === slotTarget(card.id, slot.id) && ["queued", "running"].includes(j.status)));
  const keep = async () => { if (await s.act(() => api("POST", `${s.path}/cards/${card.id}/keep`, { takeIds: fresh.map(t => t.id) }))) { await s.refreshDrawing(); s.toast(`${title} will look like this from now on.`); } };
  const current = groups.find(g => g.id === group), sum = (id: string) => groups.find(g => g.id === id)!.fields.filter(f => f.type !== "text").map(f => f.options?.filter(o => (p.values[f.id] ?? "").split(",").includes(o.id)).map(o => o.name).join(", ")).filter(x => x && x !== "None" && x !== "Nothing").slice(0, 2).join(", ");
  const face = (["character", "creature"].includes(kind) && ["hair", "face"].includes(group)) ? "calm" : sheet.main[0].id;
  const cell = (slot: Slot) => <SheetSlot key={slot.id} slot={slot} takes={takesOf(slot)} keptId={kept(slot)?.assetId} job={jobs.find(j => j.panelId === slotTarget(card.id, slot.id))} onDraw={() => void draw([slot.id])} />;
  const dice = <button className="btn sm q dice" aria-label="Surprise me" onClick={surprise}><Icon name="dice-3" /><span className="wide-only">Surprise me</span></button>;
  return <Modal full title={title} onClose={() => void close()}>
    <header className={"build-head kind-" + kind}><div className="grow"><span className="k-name">{KIND[kind].name}</span><input className="build-name" aria-label="Name" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} onFocus={e => { if (!phone) e.target.select(); }} /></div>
      <Seg label="Builder" value={tab} onChange={t => { setTab(t); if (t === "sheet") void save(); }} options={[["design", "Design"], ["sheet", "Sheet"]]} />
      {tab === "design" && !phone && dice}<button className="btn q ic" aria-label="Close" onClick={() => void close()}><Icon name="x" /></button></header>
    {tab === "design" ? <><div className="build">{phone && dice}
      <Preview url={sketchUrl(s, kind, p.values, face) + (kind === "place" ? "" : "&tall=1")} text={describe(kind, p.values)} />
      <nav className="build-nav" aria-label="Choices"><button aria-current={group === "words" ? "true" : undefined} onClick={() => setGroup("words")}><strong>In words</strong><span>{body || "Nothing written"}</span></button>
        {groups.map(g => <button key={g.id} aria-current={group === g.id ? "true" : undefined} onClick={() => setGroup(g.id)}><strong>{g.name}</strong><span>{sum(g.id) || "Not chosen"}</span></button>)}
        <button aria-current={group === "refs" ? "true" : undefined} onClick={() => setGroup("refs")}><strong>References</strong><span>{s.references.filter(r => r.cardId === card.id && !r.slot && r.status !== "replaced").length || "None yet"}</span></button></nav>
      <div className="build-fields thin" key={group}>
        {group === "words" && <label className="field">{KIND[kind].hint}<textarea className="inp" rows={9} maxLength={40000} value={body} onChange={e => setBody(e.target.value)} /></label>}
        {group === "refs" && <><p className="c2">Your own drawings or photos of {they}. They stay on this computer.</p><RefStrip cardId={card.id} role={kind === "place" ? "environment" : "portrait"} /></>}
        {current?.fields.map(f => <FieldView key={f.id} kind={kind} f={f} p={p} set={set} lock={lock} small={kind === "character" && f.id === "hair" ? "calm" : sheet.main[0].id} />)}
      </div></div>
      <footer className="build-foot"><form className="say" onSubmit={e => { e.preventDefault(); void tell(); }}><input aria-label="Or just say it" placeholder={kind === "character" ? "Or just say it: “make her older”" : "Or just say it"} maxLength={500} value={say} onChange={e => { setSay(e.target.value); setHeard(""); }} /><button className="btn q ic sm" aria-label="Change it"><Icon name="arrow-up" /></button></form>
        {heard && <span className="c2 t12" role="status">{heard}</span>}
        <button className="btn ai lg" disabled={busy || drawing} onClick={() => void draw(sheet.main.map(x => x.id))}><Icon name="sparkles" />Draw {they}</button></footer></>
    : <><div className="sheet thin"><section><h3 className="t14 w6">{kind === "character" ? "All the way round" : kind === "place" ? "The place" : "How it looks"}</h3><div className={"slots" + (kind === "place" ? " land" : "") + (sheet.main.length === 1 ? " one" : "")}>{sheet.main.map(cell)}</div>
        {kind === "character" && <><h3 className="t14 w6">Colours</h3><div className="bands">{([["hairColor", "hairColor"], ["skin", "skin"], ["eyes", "eyes"], ["cloth", "cloth"], ["cloth", "accent"]] as const).map(([table, f]) => <i key={f} title={f} style={{ background: colorOf(table, p.values[f], "#4a4744") }} />)}</div></>}</section>
      <section>{sheet.more.length > 0 && <><div className="bar"><h3 className="t14 w6 grow">{sheet.moreName}</h3><button className="btn sm" disabled={busy || drawing} onClick={() => void draw(sheet.more.filter(x => !takesOf(x).length).map(x => x.id).concat(sheet.more.every(x => takesOf(x).length) ? sheet.more.map(x => x.id) : []))}><Icon name="sparkles" />{sheet.more.every(x => takesOf(x).length) ? "Draw these again" : "Draw these"}</button></div><div className={"slots" + (kind === "place" ? " land" : " faces")}>{sheet.more.map(cell)}</div></>}
        <h3 className="t14 w6">Always the same</h3><p className="c2">{p.locked.length ? groups.flatMap(g => g.fields).filter(f => p.locked.includes(f.id)).map(f => `${f.name}: ${f.options?.find(o => o.id === p.values[f.id])?.name ?? p.values[f.id]}`).join(". ") : "Lock a choice on the Design page and nothing will change it by accident."}</p>
        <p className="c3 t12">{describe(kind, p.values)} Drawn in {LOOKS.find(l => l.id === s.project.look.id)?.name ?? "the starting look"}.</p></section></div>
      <footer className="build-foot"><button className="btn" onClick={() => setTab("design")}><Icon name="arrow-left" />Change the look</button><span className="c2 t12 grow hint">{fresh.length ? "Not right? Pick any picture to redraw just that one." : all.some(kept) ? "This is what every new picture follows." : "Pick a picture to draw it."}</span>
        <button className="btn p lg" disabled={!fresh.length || drawing} onClick={() => void keep()}>{fresh.length || !all.some(kept) ? "Save and use" : "In use"}</button></footer></>}
  </Modal>;
}
const newest = (list: Take[]) => list.reduce<Take | undefined>((a, b) => !a || b.createdAt > a.createdAt ? b : a, undefined);

function Preview({ url, text }: { url: string; text: string }) {
  // Waits for a pause in choosing, and keeps the last sketch up until the next one is ready.
  const [shown, setShown] = useState(url), [ready, setReady] = useState(true), last = useRef(url);
  useEffect(() => { if (last.current === url) return; last.current = url; const t = setTimeout(() => { const img = new Image(); img.onload = () => { if (last.current === url) { setShown(url); setReady(true); } }; img.src = url; setReady(false); }, 160); return () => clearTimeout(t); }, [url]);
  return <div className={"build-pic" + (/slot=calm/.test(url) ? " near" : "") + (ready ? "" : " wait")}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={shown} alt="Practice sketch of the choices so far" /><div><strong>What I’ll draw</strong>{text}</div></div>;
}
function FieldView({ kind, f, p, set, lock, small }: { kind: CastKind; f: Field; p: Profile; set: (id: string, v: string) => void; lock: (id: string) => void; small: string }) {
  const s = useStudio(), v = p.values[f.id] ?? "", locked = p.locked.includes(f.id), name = f.options?.find(o => o.id === v)?.name, many = v.split(",").filter(Boolean);
  if (f.type === "text") return <label className="field">{f.name}<input className="inp" maxLength={500} placeholder={f.hint} value={v} onChange={e => set(f.id, e.target.value)} /></label>;
  return <div role="group" aria-label={f.name} style={{ display: "flex", flexDirection: "column", gap: 10 }}><div className="f-head">{f.name}{f.type === "swatch" && <span>{name}</span>}<button type="button" className="btn q ic sm lock" aria-label={`${locked ? "Unlock" : "Lock"} ${f.name.toLowerCase()}`} aria-pressed={locked} onClick={() => lock(f.id)}><Icon name={locked ? "lock" : "lock-open"} size={15} /></button></div>
    <fieldset disabled={locked}>{f.type === "tiles" ? <div className={"opts" + (kind === "place" ? " wide" : "")}>{f.options!.map(o => <button type="button" key={o.id} aria-pressed={v === o.id} onClick={() => set(f.id, o.id)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sketchUrl(s, kind, { ...p.values, [f.id]: o.id }, small, true)} alt="" loading="lazy" style={f.id === "outfit" ? { objectPosition: "50% 62%" } : undefined} />{o.name}</button>)}</div>
      : f.type === "swatch" ? <div className="swatches">{f.options!.map(o => <button type="button" key={o.id} aria-label={o.name} title={o.name} aria-pressed={v === o.id} style={{ background: o.color }} onClick={() => set(f.id, o.id)} />)}</div>
        : <div className="pills">{f.options!.map(o => { const on = f.type === "many" ? many.includes(o.id) : v === o.id; return <button type="button" key={o.id} className="pill" aria-pressed={on} onClick={() => set(f.id, f.type !== "many" ? o.id : (on ? many.filter(x => x !== o.id) : [...many, o.id]).join(","))}>{o.name}</button>; })}</div>}</fieldset></div>;
}
function SheetSlot({ slot, takes, keptId, job, onDraw }: { slot: Slot; takes: Take[]; keptId?: string; job?: { status: string; error: string | null }; onDraw: () => void }) {
  const latest = newest(takes), id = latest?.assetId ?? keptId, busy = !!job && ["queued", "running"].includes(job.status), bad = job && ["failed", "unknown"].includes(job.status);
  return <button className="slot" disabled={busy} aria-label={`${id ? "Redraw" : "Draw"} ${slot.name.toLowerCase()}`} onClick={onDraw}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {id && <img src={assetUrl(id)} alt="" />}{busy && <div className="busy"><span>{job.status === "queued" ? "Waiting" : "Drawing…"}</span></div>}{bad && <span className="bad-text" role="alert">{job.error}</span>}
    <span><b>{slot.name}</b>{id && !busy && <b>{id === keptId ? "In use" : "New"}</b>}</span></button>;
}
