"use client";
import { CAST_KINDS, describe, isCast, slotTarget, SLOTS, type CastKind } from "../domain/cast.ts";
import type { Card } from "../domain/types.ts";
import { assetUrl } from "./client.ts";
import { PartnerSide } from "./Partner.tsx";
import { KIND, useStudio, type Studio } from "./studio.ts";
import { api } from "./client.ts";
import { Icon } from "./ui.tsx";

export const sketchUrl = (s: Pick<Studio, "path" | "project">, kind: CastKind, values: Record<string, string>, slot = "front", small = false) =>
  `/api${s.path}/sketch?kind=${kind}&slot=${slot}${small ? "&size=small" : ""}&look=${s.project.look.id ?? ""}&v=${encodeURIComponent(JSON.stringify(values))}`;
/** The picture that stands for a card: an approved one, any other, or for the cast a quick sketch of the choices made so far. */
export function faceOf(s: Studio, c: Card): string | null {
  const mine = s.references.filter(r => r.cardId === c.id && r.status !== "replaced"), best = mine.find(r => r.status === "approved" && ["front", "view"].includes(r.slot)) ?? mine.find(r => r.status === "approved") ?? mine[0];
  return best ? assetUrl(best.assetId) : isCast(c.kind) && s.provider.simulated ? sketchUrl(s, c.kind, c.profile.values, SLOTS[c.kind].main[0].id) : null;
}
const NEW: Record<CastKind, [string, string]> = { character: ["New character", "Someone new"], creature: ["New creature", "Something new"], place: ["New place", "Somewhere new"], object: ["New object", "A new thing"] };

export function Cast() {
  const s = useStudio();
  async function add(kind: CastKind) {
    const names = s.cards.map(c => c.title); let title = NEW[kind][1];
    for (let i = 2; names.includes(title); i++) title = `${NEW[kind][1]} ${i}`;
    const made = await s.act(() => api<Card>("POST", s.path + "/cards", { kind, title, body: "" }));
    if (made) s.build(made.id);
  }
  return <div className="split"><main className="gp stage thin" aria-label="Cast"><div className="page-in">
    <header><div><h2 className="t20 w6">Cast</h2><p className="c2">Everyone and everything that has to look the same from picture to picture.</p></div></header>
    {CAST_KINDS.map(kind => { const list = s.cards.filter(c => c.kind === kind); return <section key={kind} aria-label={KIND[kind].many}><header><h3 className="t16 w6">{KIND[kind].many}</h3></header>
      <div className="people">{list.map(c => { const face = faceOf(s, c), kept = s.references.some(r => r.cardId === c.id && r.status === "approved" && r.slot), busy = s.drawing.jobs.some(j => j.panelId.startsWith(slotTarget(c.id, "")) && ["queued", "running"].includes(j.status));
        return <button key={c.id} className={`person kind-${kind}` + (kept ? "" : " sketch")} aria-label={`Open ${c.title}`} onClick={() => s.build(c.id)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {face ? <img src={face} alt="" /> : <span className="no-face"><Icon name={KIND[kind].icon} size={28} /></span>}
          <span className="tag">{busy ? "Drawing…" : kept ? <><Icon name="check" size={12} /> Sheet ready</> : "Sketch"}</span>
          <span><strong className="cut">{c.title}</strong><span className="c2 t12 clamp" style={{ WebkitLineClamp: 2 }}>{c.body || (isCast(c.kind) ? describe(c.kind, c.profile.values) : "")}</span></span></button>; })}
        <button className="person new" onClick={() => void add(kind)}><Icon name="plus" size={20} />{NEW[kind][0]}</button></div></section>; })}
  </div></main><PartnerSide /></div>;
}
