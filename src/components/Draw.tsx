"use client";
import { useEffect, useMemo, useState } from "react";
import { usd } from "../domain/budget.ts";
import { mapPanel, TONES, uid, type Panel, type Sequence } from "../domain/strip.ts";
import type { DrawMethod, DrawRequest, Job, Take } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Seg } from "./ui.tsx";

const METHODS: Record<DrawMethod, [string, string]> = { direct: ["Draw", "Go straight to a finished picture"], rough: ["Rough", "Explore the staging first"], refine: ["Refine", "Rework the picture in use"], region: ["Area", "Change only the marked area"] };
const ended = (j: Job) => !["queued", "running"].includes(j.status);

export function Draw({ sequence, panel, preview, onPreview }: { sequence: Sequence | null; panel: Panel | null; preview: Take | null; onPreview: (t: Take | null) => void }) {
  const s = useStudio(), { provider } = s, { commit } = s.chapter;
  const scene = sequence?.sceneId ?? null, near = useMemo(() => new Set(s.links.flatMap(l => l.fromId === scene ? [l.toId] : l.toId === scene ? [l.fromId] : [])), [s.links, scene]);
  const facts = s.cards.filter(c => c.status === "canon" && c.kind !== "scene"), refs = s.references.filter(r => r.status !== "replaced");
  const relevant = (cardId: string | null) => !!cardId && (near.has(cardId) || s.cards.find(c => c.id === cardId)?.kind === "style");
  const [method, setMethod] = useState<DrawMethod>(s.region ? "region" : "direct"), [count, setCount] = useState(2), [error, setError] = useState(""), [agreed, setAgreed] = useState(false), [sending, setSending] = useState(false);
  const [useRefs, setRefs] = useState<string[]>(() => refs.filter(r => r.status === "approved" && relevant(r.cardId)).map(r => r.id)), [useFacts, setFacts] = useState<string[]>(() => facts.filter(c => relevant(c.id)).map(c => c.id));
  const [ceiling, setCeiling] = useState<number | null>(0);
  const active: DrawMethod = method === "region" && !s.region ? "direct" : s.region ? "region" : method;
  const targets = panel ? [panel] : (sequence ? sequence.panels : s.chapter.doc?.sequences.flatMap(q => q.panels) ?? []).filter(p => !p.assetId && !p.takeId && !p.locked && p.brief.trim());
  const jobs = panel ? s.drawing.jobs.filter(j => j.panelId === panel.id) : [], latest = jobs[0], takes = panel ? s.drawing.takes.filter(t => t.panelId === panel.id) : [];
  const parent = takes.find(t => t.id === panel?.takeId) ?? null, reworks = active === "refine" || active === "region";
  // Everything that would leave this computer: chosen references, and the picture being reworked.
  const blocked = [...new Set([...useRefs.flatMap(id => refs.find(r => r.id === id)?.assetId ?? []), ...(reworks && parent?.assetId ? [parent.assetId] : [])])].filter(id => !s.assets.find(a => a.id === id)?.mayShare);
  const request = (p: Panel): DrawRequest => ({ method: active, brief: p.brief, count: panel ? count : 1, referenceIds: useRefs.flatMap(id => refs.find(r => r.id === id)?.assetId ?? []), cardIds: useFacts, region: active === "region" ? s.region : null,
    parentTakeId: reworks ? parent?.id ?? null : null, width: p.w, height: p.h });

  const asked = JSON.stringify(targets.map(request));
  useEffect(() => {
    if (!provider.paid) return;
    let on = true;
    Promise.all((JSON.parse(asked) as DrawRequest[]).filter(r => r.brief.trim()).map(r => api<{ ceiling: number | null }>("POST", s.path + "/estimate", { request: r }))).then(all => { if (on) setCeiling(all.some(x => x.ceiling === null) ? null : all.reduce((n, x) => n + x.ceiling!, 0)); }, () => { if (on) setCeiling(null); });
    return () => { on = false; };
  }, [asked, provider.paid, s.path]);

  async function draw() {
    setError(""); setSending(true);
    try {
      if (!await s.chapter.flush()) throw new Error("Your latest changes aren’t saved yet, so nothing was sent.");
      for (const p of targets) await api("POST", s.path + "/jobs", { chapterId: s.chapter.id, panelId: p.id, key: uid(), confirmed: agreed, request: request(p) });
      setAgreed(false); s.setRegion(null);
    } catch (e) { setError((e as Error).message); }
    await s.refreshDrawing().catch(() => {}); setSending(false);
  }
  const use = (t: Take, approve: boolean) => {
    if (!panel) return;
    commit(d => mapPanel(d, panel.id, p => ({ ...p, assetId: t.assetId, takeId: t.id, tone: t.tone, approved: approve })));
    onPreview(null); void api("PATCH", `${s.path}/takes/${t.id}`, { status: approve ? "accepted" : "new" }).then(s.refreshDrawing, () => {});
  };
  const flip = (list: string[], id: string) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
  const busy = sending || jobs.some(j => !ended(j)), needsParent = reworks && !parent;

  return <div className="inspect thin">
    {provider.placeholder && <p className="notice quiet">No image service is connected yet. Drawing returns plain grey blocks so you can plan the page.</p>}
    {panel && takes.length > 0 && <section><h2 className="t14 w6">Takes</h2><ul className="takes">{takes.map((t, i) => { const inUse = t.id === panel.takeId, name = `Take ${i + 1}`;
      return <li key={t.id} className={(inUse ? "use " : "") + (preview?.id === t.id ? "peek " : "") + t.status}><button className="take-face" aria-label={`Preview ${name}`} aria-pressed={preview?.id === t.id} style={{ background: TONES[t.tone], aspectRatio: `${Math.max(.5, Math.min(2, panel.w / panel.h))}` }} onClick={() => onPreview(preview?.id === t.id || inUse ? null : t)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {t.assetId && <img src={assetUrl(t.assetId)} alt="" />}</button>
        <span className="lab-row t12"><strong>{name}</strong><span className="c3">{inUse ? panel.approved ? "Approved" : "In use" : t.status === "rejected" ? "Rejected" : t.source === "import" ? "Imported" : t.rough ? "Rough" : t.source === "placeholder" ? "Placeholder" : "New"}</span></span>
        {!inUse && <span className="bar"><button className="btn sm" disabled={panel.locked} onClick={() => use(t, false)}>Use</button><button className="btn sm q" onClick={() => { void api("PATCH", `${s.path}/takes/${t.id}`, { status: t.status === "rejected" ? "new" : "rejected" }).then(s.refreshDrawing); }}>{t.status === "rejected" ? "Keep" : "Reject"}</button></span>}
        {inUse && !panel.approved && <button className="btn sm p" onClick={() => use(t, true)}>Approve</button>}</li>; })}</ul></section>}
    {panel ? <>
      {s.region ? <div className="lab-row"><strong className="t14">Change the marked area</strong><button className="btn sm q" onClick={() => s.setRegion(null)}>Clear area</button></div>
        : <><Seg label="Method" value={active} onChange={setMethod} options={provider.methods.filter(m => m !== "region").map(m => [m, METHODS[m][0]] as const)} /><p className="c2 t12">{METHODS[active][1]}</p></>}
      <label className="field">{active === "region" || active === "refine" ? "What should change" : "What it shows"}<textarea className="inp" rows={4} maxLength={4000} value={panel.brief} onChange={e => commit(d => mapPanel(d, panel.id, p => ({ ...p, brief: e.target.value })), "brief" + panel.id)} /></label>
    </> : <><h2 className="t14 w6">{sequence ? sequence.title : "Whole chapter"}</h2><p className="c2">{targets.length ? `${targets.length} ${targets.length === 1 ? "picture has" : "pictures have"} a description but nothing drawn. You’ll get one take of each.` : "Every described picture has something drawn. Select one to draw more takes."}</p></>}
    {(facts.length > 0 || refs.length > 0) && <details open={useRefs.length + useFacts.length > 0}><summary>Sharing {useRefs.length} {useRefs.length === 1 ? "picture" : "pictures"} and {useFacts.length} {useFacts.length === 1 ? "fact" : "facts"}</summary>
      {refs.length > 0 && <ul className="ref-pick">{refs.map(r => <li key={r.id}><button aria-pressed={useRefs.includes(r.id)} aria-label={r.label} title={r.label} onClick={() => setRefs(flip(useRefs, r.id))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetUrl(r.assetId)} alt="" /></button></li>)}</ul>}
      {facts.map(c => <label key={c.id} className="check"><input type="checkbox" checked={useFacts.includes(c.id)} onChange={() => setFacts(flip(useFacts, c.id))} /><span>{c.title}<span className="c3 t12"> {KIND[c.kind].name}</span></span></label>)}</details>}
    {!provider.placeholder && blocked.length > 0 && <div className="notice">{blocked.length} chosen {blocked.length === 1 ? "picture is" : "pictures are"} private. <button className="btn sm" onClick={() => void s.act(async () => { for (const id of blocked) await api("PATCH", `${s.path}/assets/${id}`, { mayShare: true }); })}>Allow sending to {provider.name}</button></div>}
    {provider.paid && <label className="check"><input type="checkbox" checked={agreed} disabled={ceiling === null} onChange={e => setAgreed(e.target.checked)} /><span>{ceiling === null ? "The cost can’t be estimated, so this can’t be sent." : `Send to ${provider.name}. Costs up to ${usd(ceiling)}.`}</span></label>}
    {error && <p role="alert" className="bad-text">{error}</p>}
    {needsParent && <p className="c2 t12">Choose a take to work from first.</p>}
    {panel && <div className="lab-row"><span className="c2 t12 grow">How many takes</span><Seg label="How many takes" value={String(count)} onChange={n => setCount(Number(n))} options={Array.from({ length: provider.maxCount }, (_, i) => [String(i + 1), String(i + 1)] as const)} /></div>}
    <button className="btn p lg" disabled={busy || needsParent || !targets.length || (panel ? !panel.brief.trim() : false) || (provider.paid && !agreed) || panel?.locked} onClick={() => void draw()}><Icon name="sparkles" />{panel ? `Draw ${count} ${count === 1 ? "take" : "takes"}` : `Draw ${targets.length} ${targets.length === 1 ? "picture" : "pictures"}`}</button>

    {latest && <div className="job" role="status">{latest.status === "queued" && <><span>Waiting its turn</span><Stop job={latest} /></>}{latest.status === "running" && <><span>Drawing…</span><Stop job={latest} /></>}
      {latest.status === "failed" && <><span className="bad-text">Nothing was drawn. {latest.error}</span><button className="btn sm" onClick={() => void draw()} disabled={provider.paid && !agreed}>Try again</button></>}
      {latest.status === "unknown" && <span className="bad-text">Contact was lost, so we can’t tell whether this was drawn or charged. {latest.costState === "unconfirmed" && "Its cost stays on hold until you check it on the usage page."}</span>}
      {latest.status === "cancelled" && <span className="c2">Stopped.{latest.costState === "unconfirmed" && " The service may still charge for it, so the cost stays on hold."}</span>}</div>}
  </div>;
}
function Stop({ job }: { job: Job }) {
  const s = useStudio();
  return <button className="btn sm" title={job.costState === "reserved" && job.status === "running" ? "The service may still charge for this" : undefined} onClick={() => void api("POST", `${s.path}/jobs/${job.id}/cancel`).then(s.refreshDrawing)}><Icon name="player-stop" />Stop</button>;
}
