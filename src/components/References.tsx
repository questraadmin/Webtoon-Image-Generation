"use client";
import { useState } from "react";
import { REF_ROLES, type Reference, type RefRole } from "../domain/types.ts";
import { isCast } from "../domain/cast.ts";
import { api, assetUrl } from "./client.ts";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Menu, Modal, pickFiles, Status } from "./ui.tsx";

const NAME: Record<RefRole, string> = { sheet: "Reference sheet", portrait: "Portrait", expression: "Expression", outfit: "Outfit", environment: "Environment", "art style": "Art style", other: "Other" };

/** Every picture that shows what someone or somewhere looks like, grouped by who it belongs to. */
export function References() {
  const s = useStudio(), kinds = ["character", "place", "creature", "object", "world", "style"] as const, owners = s.cards.filter(c => (kinds as readonly string[]).includes(c.kind));
  return <>{kinds.filter(k => k === "character" || owners.some(c => c.kind === k)).map(kind => <section key={kind} className="ref-group"><header><h3 className="t16 w6 grow">{KIND[kind].many}</h3><button className="btn sm" onClick={() => s.editCard({ kind })}><Icon name="plus" size={14} />New {KIND[kind].name.toLowerCase()}</button></header>
      {owners.filter(c => c.kind === kind).map(c => <article key={c.id} className={"ref-owner" + (s.cardId === c.id ? " on" : "")}>
        <div className="ref-owner-text"><Status canon={c.status === "canon"} /><h4 className="t14 w6">{c.title}</h4><p className="c2 clamp">{c.body}</p>
          <div className="bar"><button className="btn sm" aria-label={`Open ${c.title}`} onClick={() => isCast(c.kind) ? s.build(c.id) : s.editCard(c)}>Open</button><button className="btn sm q" aria-pressed={s.cardId === c.id} onClick={() => s.selectCard(s.cardId === c.id ? null : c.id)}>Ask about this</button></div></div>
        <RefStrip cardId={c.id} role={kind === "character" ? "sheet" : kind === "place" || kind === "world" ? "environment" : kind === "style" ? "art style" : "other"} /></article>)}
      {!owners.some(c => c.kind === kind) && <p className="c3">None yet.</p>}</section>)}
    <section className="ref-group"><header><h3 className="t16 w6">Not attached to anything</h3></header><RefStrip cardId={null} /></section></>;
}

export function RefStrip({ cardId, role = "other" }: { cardId: string | null; role?: RefRole }) {
  const s = useStudio(), [open, setOpen] = useState<string | null>(null), all = s.references.filter(r => r.cardId === cardId), current = all.filter(r => r.status !== "replaced");
  const add = async (replacesId?: string) => {
    const assets = await s.addArtwork(await pickFiles(!replacesId));
    for (const a of assets) await s.act(() => api("POST", s.path + "/refs", { assetId: a.id, cardId, role, label: a.name.replace(/\.\w+$/, ""), replacesId }));
  };
  const showing = s.references.find(r => r.id === open);
  return <ul className="ref-strip">{current.map(r => <li key={r.id} className="ref"><button className="ref-face" aria-label={`Open ${r.label}`} onClick={() => setOpen(r.id)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={assetUrl(r.assetId)} alt={r.label} /></button>
    <span className="cut t12">{r.label}</span><span className="c3 t12">{r.status === "approved" ? "Approved" : "Not approved"}</span></li>)}
    <li><button className="ref-add" onClick={() => void add()}><Icon name="upload" />Add pictures</button></li>
    {showing && <Detail key={showing.id} r={showing} onClose={() => setOpen(null)} onReplace={() => void add(showing.id).then(() => setOpen(null))} onOpen={setOpen} />}</ul>;
}

function Detail({ r, onClose, onReplace, onOpen }: { r: Reference; onClose: () => void; onReplace: () => void; onOpen: (id: string) => void }) {
  const s = useStudio(), asset = s.assets.find(a => a.id === r.assetId), [label, setLabel] = useState(r.label), [removing, setRemoving] = useState(false);
  const patch = (body: object) => void s.act(() => api("PATCH", `${s.path}/refs/${r.id}`, body));
  const past: Reference[] = [];
  for (let x: Reference | undefined = r; x?.replacesId; ) { x = s.references.find(o => o.id === x!.replacesId); if (x) past.push(x); }
  return <Modal title={r.label || "Reference"} onClose={onClose} wide><div className="ref-detail">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={assetUrl(r.assetId)} alt={r.label} />
    <div className="stack">
      <label className="field">Name<input className="inp" value={label} maxLength={200} onChange={e => setLabel(e.target.value)} onBlur={() => { if (label !== r.label) patch({ label }); }} /></label>
      <label className="field">Shows<select className="inp" value={r.role} onChange={e => patch({ role: e.target.value })}>{REF_ROLES.map(x => <option key={x} value={x}>{NAME[x]}</option>)}</select></label>
      <label className="field">Belongs to<select className="inp" value={r.cardId ?? ""} onChange={e => patch({ cardId: e.target.value || null })}><option value="">Nothing yet</option>{s.cards.filter(c => c.kind !== "scene" && c.kind !== "premise").map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={asset?.mayShare ?? false} onChange={e => void s.act(() => api("PATCH", `${s.path}/assets/${r.assetId}`, { mayShare: e.target.checked }))} /><span>May be sent to an image service<span className="c2 t12">Off keeps this picture on your computer.</span></span></label>
      {asset && <p className="c3 t12">{asset.width} × {asset.height} · {(asset.bytes / 1048576).toFixed(1)} MB</p>}
      <div className="bar wrap">{r.status === "replaced" ? <button className="btn p" onClick={() => patch({ restore: true })}>Use this one again</button> : <>
        <button className={"btn" + (r.status === "approved" ? "" : " p")} onClick={() => patch({ status: r.status === "approved" ? "idea" : "approved" })}>{r.status === "approved" ? "Remove approval" : "Approve"}</button><button className="btn" onClick={onReplace}><Icon name="replace" />Replace</button></>}
        <Menu label="More" items={[{ label: "Remove this reference", icon: "trash", danger: true, run: () => { setRemoving(true); } }]} /></div>
      {removing && <div className="notice" role="alert">Remove this reference? The picture stays anywhere it’s used in a chapter.<button className="btn sm" onClick={() => setRemoving(false)}>Keep it</button><button className="btn sm danger" onClick={() => { void s.act(() => api("DELETE", `${s.path}/refs/${r.id}`)); onClose(); }}>Remove</button></div>}
      {past.length > 0 && <div><h3 className="t13 w6">Earlier pictures</h3><ul className="ref-past">{past.map(o => <li key={o.id}><button aria-label={`Open earlier picture ${o.label}`} onClick={() => onOpen(o.id)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetUrl(o.assetId)} alt="" /></button></li>)}</ul></div>}
    </div></div></Modal>;
}
