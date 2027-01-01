"use client";
import { useEffect, useMemo, useState } from "react";
import { isCast } from "../domain/cast.ts";
import { usd } from "../domain/budget.ts";
import { mapPanel, TONES, uid, type Panel, type Sequence } from "../domain/strip.ts";
import { ANGLES, ENERGIES, MOODS, SHOTS, TIMES, WEATHERS, type Advice, type Direction } from "../domain/direction.ts";
import type { DrawMethod, DrawRequest, Job, Take } from "../domain/types.ts";
import { api, assetUrl } from "./client.ts";
import { KIND, useStudio } from "./studio.ts";
import { Icon, Seg, usePhone } from "./ui.tsx";

const METHODS: Record<DrawMethod, [string, string]> = { direct: ["Draw", "Go straight to a finished picture"], rough: ["Rough", "Explore the staging first"], refine: ["Refine", "Rework the picture in use"], region: ["Area", "Change only the marked area"] };
const cap = (t: string) => t[0].toUpperCase() + t.slice(1), named = <T extends string>(list: readonly (readonly [T, string])[], id: T) => list.find(x => x[0] === id)![1];
const sayDirection = (d: Direction) => [named(SHOTS, d.shot), d.angle !== "level" && named(ANGLES, d.angle), d.energy !== "still" && named(ENERGIES, d.energy), cap(d.mood), cap(d.time), d.weather !== "clear" && cap(d.weather)].filter(Boolean).join(", ");
const ended = (j: Job) => !["queued", "running"].includes(j.status);

export function Draw({ sequence, panel, preview, onPreview, onSent }: { sequence: Sequence | null; panel: Panel | null; preview: Take | null; onPreview: (t: Take | null) => void; onSent?: () => void }) {
  const s = useStudio(), phone = usePhone(), { provider } = s, { commit } = s.chapter;
  const scene = sequence?.sceneId ?? null, near = useMemo(() => new Set(s.links.flatMap(l => l.fromId === scene ? [l.toId] : l.toId === scene ? [l.fromId] : [])), [s.links, scene]);
  // The practice artist runs on this computer, so it may see ideas as well as canon.
  const facts = s.cards.filter(c => provider.simulated ? isCast(c.kind) : c.status === "canon" && c.kind !== "scene"), refs = s.references.filter(r => r.status !== "replaced");
  const relevant = (cardId: string | null) => !!cardId && (near.has(cardId) || s.cards.find(c => c.id === cardId)?.kind === "style");
  const [method, setMethod] = useState<DrawMethod>(s.region ? "region" : "direct"), [count, setCount] = useState(2), [error, setError] = useState(""), [agreed, setAgreed] = useState(false), [sending, setSending] = useState(false);
  const [useRefs, setRefs] = useState<string[]>(() => refs.filter(r => r.status === "approved" && relevant(r.cardId)).map(r => r.id)), [useFacts, setFacts] = useState<string[]>(() => facts.filter(c => provider.simulated || relevant(c.id)).map(c => c.id));
  const [note, setNote] = useState(""), [advice, setAdvice] = useState<Advice | null>(null), [follow, setFollow] = useState(true);
  const [ceiling, setCeiling] = useState<number | null>(0);
  const active: DrawMethod = method === "region" && !s.region ? "direct" : s.region ? "region" : method;
  const targets = panel ? [panel] : (sequence ? sequence.panels : s.chapter.doc?.sequences.flatMap(q => q.panels) ?? []).filter(p => !p.assetId && !p.takeId && !p.locked && p.brief.trim());
  const jobs = panel ? s.drawing.jobs.filter(j => j.panelId === panel.id) : [], latest = jobs[0], takes = panel ? s.drawing.takes.filter(t => t.panelId === panel.id) : [];
  const parent = takes.find(t => t.id === panel?.takeId) ?? null, blocked = useRefs.map(id => refs.find(r => r.id === id)).filter(r => r && !s.assets.find(a => a.id === r.assetId)?.mayShare);
  const chapterId = s.chapter.id, asks = panel?.brief.trim() ? `${panel.id}|${panel.brief}` : "", about = panel?.id;
  // The director reads the saved chapter, so wait for the words to settle first.
  const { flush } = s.chapter;
  useEffect(() => {
    if (!asks || !provider.simulated) return;
    let on = true;
    const t = setTimeout(() => void flush().then(() => api<Advice>("POST", s.path + "/advice", { chapterId, panelId: about })).then(a => { if (on) setAdvice(a); }, () => { if (on) setAdvice(null); }), 500);
    return () => { on = false; clearTimeout(t); };
  }, [asks, about, chapterId, s.path, provider.simulated, flush]);
  const staged = panel?.direction ?? (follow ? advice?.direction ?? null : null);
  const request = (p: Panel): DrawRequest => ({ note: active === "refine" || active === "region" ? note.trim() || p.brief : "", direction: p.direction ?? (p.id === panel?.id ? staged : null), sheet: null, method: active, brief: p.brief, count: panel ? count : 1, referenceIds: useRefs.flatMap(id => refs.find(r => r.id === id)?.assetId ?? []), cardIds: useFacts, region: active === "region" ? s.region : null,
    parentTakeId: active === "refine" || active === "region" ? parent?.id ?? null : null, width: p.w, height: p.h });

  const asked = JSON.stringify(targets.map(request));
  useEffect(() => {
    if (!provider.paid) return;
    let on = true;
    Promise.all((JSON.parse(asked) as DrawRequest[]).filter(r => r.brief.trim()).map(r => api<{ ceiling: number | null }>("POST", s.path + "/estimate", { request: r }))).then(all => { if (on) setCeiling(all.some(x => x.ceiling === null) ? null : all.reduce((n, x) => n + x.ceiling!, 0)); }, () => { if (on) setCeiling(null); });
    return () => { on = false; };
  }, [asked, provider.paid, s.path]);

  async function draw(change: Partial<DrawRequest> = {}) {
    setError(""); setSending(true);
    try {
      if (!await s.chapter.flush()) throw new Error("Your latest changes aren’t saved yet, so nothing was sent.");
      for (const p of targets) {
        const r = { ...request(p), ...change };
        if (provider.simulated) {
          // Story memory puts the people and places this picture is about first. The director stages the ones nobody has staged yet.
          const order = await api<string[]>("POST", s.path + "/recall", { text: p.brief, sceneId: s.chapter.doc?.sequences.find(q => q.panels.some(x => x.id === p.id))?.sceneId ?? null });
          r.cardIds = order.filter(id => r.cardIds.includes(id));
          if (!r.direction && follow && !r.parentTakeId) r.direction = (await api<Advice>("POST", s.path + "/advice", { chapterId: s.chapter.id, panelId: p.id })).direction;
        }
        await api("POST", s.path + "/jobs", { chapterId: s.chapter.id, panelId: p.id, key: uid(), confirmed: agreed, request: r });
      }
      setAgreed(false); s.setRegion(null); setNote(""); onSent?.();
    } catch (e) { setError((e as Error).message); }
    await s.refreshDrawing().catch(() => {}); setSending(false);
  }
  const use = (t: Take, approve: boolean) => {
    if (!panel) return;
    commit(d => mapPanel(d, panel.id, p => ({ ...p, assetId: t.assetId, takeId: t.id, tone: t.tone, approved: approve, breakout: t.id === p.takeId ? p.breakout : null })));
    onPreview(null); void api("PATCH", `${s.path}/takes/${t.id}`, { status: approve ? "accepted" : "new" }).then(s.refreshDrawing, () => {});
  };
  const reject = (t: Take) => {
    const gone = t.status !== "rejected";
    if (gone && panel?.takeId === t.id) commit(d => mapPanel(d, panel.id, p => ({ ...p, assetId: null, takeId: null, approved: false, breakout: null })));
    void api("PATCH", `${s.path}/takes/${t.id}`, { status: gone ? "rejected" : "new" }).then(s.refreshDrawing);
  };
  const revise = (t: Take, words: string) => { if (panel && words.trim()) void draw({ method: "refine", parentTakeId: t.id, note: words.trim(), count: 1, region: null, direction: t.direction }); };
  const stage = (x: Partial<Direction> | null) => panel && commit(d => mapPanel(d, panel.id, p => ({ ...p, direction: x && { ...(p.direction ?? advice?.direction ?? BASE), ...x } })), "stage" + panel.id);
  const flip = (list: string[], id: string) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
  const busy = sending || jobs.some(j => !ended(j)), needsParent = (active === "refine" || active === "region") && !parent;

  return <div className="inspect thin">
    {provider.simulated ? <p className="c2 t12"><span className="sim">Simulated</span> Drawn by code on this computer. No AI, no cost.</p> : provider.placeholder && <p className="notice quiet">No image service is connected yet. Drawing returns plain grey blocks so you can plan the page.</p>}
    {panel && takes.length > 0 && <section><h2 className="t14 w6">Takes</h2><ul className="takes">{takes.map((t, i) => { const inUse = t.id === panel.takeId, name = `Take ${i + 1}`;
      return <li key={t.id} data-take={name} className={(inUse ? "use " : "") + (preview?.id === t.id ? "peek " : "") + t.status}><button className="take-face" aria-label={`Preview ${name}`} aria-pressed={preview?.id === t.id} style={{ background: TONES[t.tone], aspectRatio: `${Math.max(.5, Math.min(2, panel.w / panel.h))}` }} onClick={() => onPreview(preview?.id === t.id || inUse ? null : t)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {t.assetId && <img src={assetUrl(t.assetId)} alt="" />}</button>
        <span className="lab-row t12"><strong>{name}</strong><span className="c3">{inUse ? panel.approved ? "Approved" : "In use" : t.status === "rejected" ? "Rejected" : t.note ? "Revised" : t.source === "import" ? "Imported" : t.rough ? "Rough" : t.source === "placeholder" ? "Placeholder" : "New"}</span></span>
        {t.note && <span className="c2 t12">“{t.note}”</span>}
        {t.review && t.status !== "rejected" && <Checks t={t} />}
        {!inUse && <span className="bar"><button className="btn sm" disabled={panel.locked} onClick={() => use(t, false)}>Use</button><button className="btn sm q" onClick={() => reject(t)}>{t.status === "rejected" ? "Keep" : "Reject"}</button></span>}
        {inUse && <span className="bar">{!panel.approved && <button className="btn sm p" onClick={() => use(t, true)}>Approve</button>}<button className="btn sm q" disabled={panel.locked} onClick={() => reject(t)}>Reject</button></span>}
        {t.source === "simulated" && t.status !== "rejected" && !panel.locked && <Revise take={t} busy={busy} onRevise={w => revise(t, w)} />}</li>; }).reverse()}</ul></section>}
    {panel ? <>
      {s.region ? <div className="lab-row"><strong className="t14">Change the marked area</strong><button className="btn sm q" onClick={() => s.setRegion(null)}>Clear area</button></div>
        : <><Seg label="Method" value={active} onChange={setMethod} options={provider.methods.filter(m => m !== "region" && !(provider.simulated && m === "refine")).map(m => [m, METHODS[m][0]] as const)} /><p className="c2 t12">{METHODS[active][1]}</p></>}
      {(active === "region" || active === "refine") && <label className="field">What should change<textarea className="inp" rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></label>}
      {active !== "region" && <label className="field">What it shows<textarea className="inp" rows={3} maxLength={4000} value={panel.brief} onChange={e => commit(d => mapPanel(d, panel.id, p => ({ ...p, brief: e.target.value })), "brief" + panel.id)} /></label>}
      {active !== "region" && provider.simulated && advice && panel.brief.trim() && <section className={"advice" + (panel.direction ? " used" : "")} aria-label="Visual Director"><div className="bar"><strong className="grow">{panel.direction ? "Your staging" : "The director suggests"}</strong><span className="sim">Simulated</span></div>
        <p>{sayDirection(panel.direction ?? advice.direction)}</p>{!panel.direction && <p className="c2 t12">{advice.why}</p>}
        <div className="bar wrap">{panel.direction ? <button className="btn sm" onClick={() => stage(null)}>Go back to the suggestion</button> : <><button className="btn sm" onClick={() => stage(advice.direction)}>Keep this</button><label className="check"><input type="checkbox" checked={follow} onChange={e => setFollow(e.target.checked)} /><span>Follow it when drawing</span></label></>}</div>
        <details><summary>Change the staging</summary><div className="grid2" style={{ marginTop: 10 }}>{([["shot", "View", SHOTS], ["angle", "Angle", ANGLES], ["energy", "Energy", ENERGIES], ["mood", "Feeling", MOODS.map(x => [x, cap(x)])], ["time", "Light", TIMES.map(x => [x, cap(x)])], ["weather", "Weather", WEATHERS.map(x => [x, cap(x)])]] as [keyof Direction, string, [string, string][]][]).map(([key, label, list]) =>
          <label key={key} className="field">{label}<select className="inp" value={(panel.direction ?? advice.direction)[key]} onChange={e => stage({ [key]: e.target.value } as Partial<Direction>)}>{list.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>)}</div></details>
        <details><summary>Light, framing and references</summary><dl style={{ marginTop: 8 }}><dt>Light</dt><dd>{advice.lighting}</dd><dt>Frame</dt><dd>{advice.composition}</dd><dt>Pose</dt><dd>{advice.pose}</dd></dl>
          {advice.references.length > 0 && <ul className="takes-refs">{advice.references.map(r => <li key={r.id} className="t12"><strong>{r.title}</strong> <span className="c3">{r.why}</span></li>)}</ul>}</details></section>}
    </> : <><h2 className="t14 w6">{sequence ? sequence.title : "Whole chapter"}</h2><p className="c2">{targets.length ? `${targets.length} ${targets.length === 1 ? "picture has" : "pictures have"} a description but nothing drawn. You’ll get one take of each.` : "Every described picture has something drawn. Select one to draw more takes."}</p></>}
    {(facts.length > 0 || refs.length > 0) && <details open={!phone && useRefs.length + useFacts.length > 0}><summary>Sharing {useRefs.length} {useRefs.length === 1 ? "picture" : "pictures"} and {useFacts.length} {useFacts.length === 1 ? "fact" : "facts"}</summary>
      {refs.length > 0 && <ul className="ref-pick">{refs.map(r => <li key={r.id}><button aria-pressed={useRefs.includes(r.id)} aria-label={r.label} title={r.label} onClick={() => setRefs(flip(useRefs, r.id))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={assetUrl(r.assetId)} alt="" /></button></li>)}</ul>}
      {facts.map(c => <label key={c.id} className="check"><input type="checkbox" checked={useFacts.includes(c.id)} onChange={() => setFacts(flip(useFacts, c.id))} /><span>{c.title}<span className="c3 t12"> {KIND[c.kind].name}</span></span></label>)}</details>}
    {!provider.placeholder && blocked.length > 0 && <div className="notice">{blocked.length} chosen {blocked.length === 1 ? "picture is" : "pictures are"} private. <button className="btn sm" onClick={() => void s.act(async () => { for (const r of blocked) await api("PATCH", `${s.path}/assets/${r!.assetId}`, { mayShare: true }); })}>Allow sending to {provider.name}</button></div>}
    {provider.paid && <label className="check"><input type="checkbox" checked={agreed} disabled={ceiling === null} onChange={e => setAgreed(e.target.checked)} /><span>{ceiling === null ? "The cost can’t be estimated, so this can’t be sent." : `Send to ${provider.name}. Costs up to ${usd(ceiling)}.`}</span></label>}
    {error && <p role="alert" className="bad-text">{error}</p>}
    {needsParent && <p className="c2 t12">Choose a take to work from first.</p>}
    {panel && <div className="lab-row"><span className="c2 t12 grow">How many takes</span><Seg label="How many takes" value={String(count)} onChange={n => setCount(Number(n))} options={Array.from({ length: provider.maxCount }, (_, i) => [String(i + 1), String(i + 1)] as const)} /></div>}
    {(panel || targets.length > 0) && <button className="btn ai lg" disabled={busy || needsParent || !targets.length || (panel ? !panel.brief.trim() : false) || (provider.paid && !agreed) || panel?.locked} onClick={() => void draw()}><Icon name="sparkles" />{panel ? `Draw ${count} ${count === 1 ? "take" : "takes"}` : `Draw ${targets.length} ${targets.length === 1 ? "picture" : "pictures"}`}</button>}

    {latest && <div className="job" role="status">{latest.status === "queued" && <><span>Waiting its turn</span><Stop job={latest} /></>}{latest.status === "running" && <><span>Drawing…</span><Stop job={latest} /></>}
      {latest.status === "failed" && <><span className="bad-text">Nothing was drawn. {latest.error}</span><button className="btn sm" onClick={() => void draw(latest.request.method === "refine" ? { method: "refine", parentTakeId: latest.request.parentTakeId, note: latest.request.note, count: latest.request.count } : {})} disabled={provider.paid && !agreed}>Try again</button></>}
      {latest.status === "unknown" && <span className="bad-text">Contact was lost, so we can’t tell whether this was drawn or charged. {latest.costState === "unconfirmed" && "Its cost stays on hold until you check it on the usage page."}</span>}
      {latest.status === "cancelled" && <span className="c2">Stopped.{latest.costState === "unconfirmed" && " The service may still charge for it, so the cost stays on hold."}</span>}</div>}
  </div>;
}
const BASE: Direction = { shot: "medium", angle: "level", energy: "still", mood: "calm", time: "day", weather: "clear" };
function Checks({ t }: { t: Take }) {
  const { checks, summary } = t.review!, bad = checks.filter(c => !c.ok);
  return bad.length ? <ul className="checks" aria-label="Quality check">{bad.map(c => <li key={c.id}><Icon name="alert-triangle" size={14} />{c.note}</li>)}</ul> : <p className="checks" style={{ flexDirection: "row", gap: 6 }}><Icon name="check" size={14} />{summary}</p>;
}
function Revise({ take, busy, onRevise }: { take: Take; busy: boolean; onRevise: (words: string) => void }) {
  const [open, setOpen] = useState(false), [words, setWords] = useState(""), fix = take.review?.fix;
  if (!open) return <span className="bar"><button className="btn sm q" disabled={busy} onClick={() => setOpen(true)}><Icon name="pencil" size={14} />Change it</button>{fix && <button className="btn sm" disabled={busy} onClick={() => onRevise(fix)}>{fix}</button>}</span>;
  return <form className="stack" style={{ gap: 8 }} onSubmit={e => { e.preventDefault(); onRevise(words); setOpen(false); setWords(""); }}><div className="say"><input autoFocus aria-label="What should change" placeholder="What should change?" maxLength={2000} value={words} onChange={e => setWords(e.target.value)} /><button className="btn ai ic sm" aria-label="Draw the change" disabled={busy || !words.trim()}><Icon name="sparkles" /></button></div>
    <div className="pills">{["Move closer", "Pull back", "Make it night", "Look angrier"].map(x => <button key={x} type="button" className="btn sm" disabled={busy} onClick={() => { onRevise(x); setOpen(false); }}>{x}</button>)}</div></form>;
}
function Stop({ job }: { job: Job }) {
  const s = useStudio();
  return <button className="btn sm" title={job.costState === "reserved" && job.status === "running" ? "The service may still charge for this" : undefined} onClick={() => void api("POST", `${s.path}/jobs/${job.id}/cancel`).then(s.refreshDrawing)}><Icon name="player-stop" />Stop</button>;
}
