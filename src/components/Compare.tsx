"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usd } from "../domain/budget.ts";
import { TASKS } from "../domain/text.ts";
import { CARD_KINDS, SCORES, type CardKind, type CompareCase, type CompareRun, type CompareSummary } from "../domain/types.ts";
import { api, saveFile, when } from "./client.ts";
import { Beats } from "./Partner.tsx";
import { KIND } from "./studio.ts";
import { Icon, Menu, Modal, Seg, useToast } from "./ui.tsx";

type Model = { id: string; name: string; company: string; model: string; paid: boolean; blocked: string | null };
type Data = { cases: CompareCase[]; runs: CompareRun[]; summary: CompareSummary[]; sets: string[]; models: Model[] };
const TASK: Record<string, string> = { story: "Story development", continuity: "Canon and continuity", visual: "Visual direction", sequence: "Picture sequence", revision: "Revision" };

export function Compare() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(""), [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState(false), [tab, setTab] = useState<"cases" | "totals">("cases");
  const toast = useToast(), file = useRef<HTMLInputElement>(null);
  const load = useCallback(() => api<Data>("GET", "/compare").then(d => { setData(d); setError(""); }, e => setError(e.message)), []);
  const running = data?.runs.some(r => r.status === "queued" || r.status === "running");
  useEffect(() => { const t = setTimeout(() => void load()); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (!running) return; const t = setInterval(() => void load(), 900); return () => clearInterval(t); }, [running, load]);
  if (!data) return <div className="room center"><p className="c2" role="status">{error || "Opening…"}</p></div>;
  const act = async (work: () => Promise<unknown>) => { try { await work(); await load(); return true; } catch (e) { toast.show((e as Error).message, { bad: true }); return false; } };
  const current = data.cases.find(c => c.id === open) ?? data.cases[0];
  async function read(f?: File) {
    if (!f) return;
    let cases: unknown; try { cases = JSON.parse(await f.text()); } catch { toast.show(`${f.name} isn’t a JSON file.`, { bad: true }); return; }
    if (await act(() => api("POST", "/compare/cases", { cases }))) toast.show(`Added the cases in ${f.name}.`);
  }
  const names = new Map(data.models.map(m => [m.id, m.name])), title = (id: string) => data.cases.find(c => c.id === id)?.title ?? "Deleted case";
  function csv() {
    const quote = (v: unknown) => { const t = String(v ?? ""); return `"${(/^[=+\-@\t]/.test(t) ? "'" : "") + t.replaceAll('"', '""')}"`; };
    const head = ["case", "provider", "model", "instructions", "version", "status", "valid format", ...SCORES.map(x => x.name), "would use it", "notes", "seconds", "cost usd", "input tokens", "output tokens", "reasoning tokens"];
    return [head, ...data!.runs.filter(r => r.shown).map(r => [title(r.caseId), names.get(r.provider!), r.model, r.instructionSet, r.instructionHash, r.status, r.valid, ...SCORES.map(x => r.scores?.[x.id]), r.accepted, r.notes, r.ms === null ? "" : r.ms / 1000, r.cost === null ? "" : r.cost / 1e6, r.inputTokens, r.outputTokens, r.reasoningTokens])].map(row => row.map(quote).join(",")).join("\r\n");
  }
  const save = (kind: "json" | "csv") => void saveFile(new Blob([kind === "csv" ? "\ufeff" + csv() : JSON.stringify({ exportedAt: new Date().toISOString(), cases: data.cases, answers: data.runs.filter(r => r.shown), totals: data.summary }, null, 2)], { type: kind === "csv" ? "text/csv" : "application/json" }), `model-comparison.${kind}`).catch(e => toast.show((e as Error).message, { bad: true }));
  return <div className="room compare"><header className="top"><Link href="/usage" className="btn q"><Icon name="arrow-left" />Usage</Link><h1 className="t16 w6">Compare models</h1><Seg label="Show" value={tab} onChange={setTab} options={[["cases", "Cases"], ["totals", "Totals"]]} /><span className="grow" />
      <Menu label="Export" icon="download" text="Export" className="btn" items={[{ label: "Spreadsheet (.csv)", disabled: !data.runs.length, run: () => save("csv") }, { label: "Everything (.json)", disabled: !data.runs.length, run: () => save("json") }]} /></header>
    {tab === "totals" ? <main className="gp stage thin"><Totals list={data.summary} names={names} /></main> : <div className="compare-split">
      <aside className="gp left"><div className="bar"><button className="btn grow" onClick={() => setAdding(true)}><Icon name="plus" />Add case</button><button className="btn" onClick={() => file.current?.click()}>Import</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { void read(e.target.files?.[0]); e.target.value = ""; }} /></div>
        <nav className="list thin" aria-label="Cases">{data.cases.map(c => <button key={c.id} className="row" aria-current={c.id === current?.id || undefined} onClick={() => setOpen(c.id)}><span className="cut">{c.title}</span><span className="count">{data.runs.filter(r => r.caseId === c.id && r.ratedAt).length || ""}</span></button>)}</nav></aside>
      <main className="gp stage thin">{!current ? <div className="empty"><h2 className="t20 w6">Give every model the same task</h2><p className="c2">Add a case: a message, and the story facts that go with it. You then rate the answers without knowing who wrote them.</p><button className="btn p" onClick={() => setAdding(true)}>Add case</button></div>
        : <Case key={current.id} item={current} data={data} act={act} onDelete={() => void act(() => api("DELETE", `/compare/cases/${current.id}`)).then(() => setOpen(null))} />}</main></div>}
    {adding && <AddCase onClose={() => setAdding(false)} onSave={async c => { if (await act(() => api("POST", "/compare/cases", { cases: [c] }))) setAdding(false); }} />}{toast.node}</div>;
}

function Case({ item, data, act, onDelete }: { item: CompareCase; data: Data; act: (w: () => Promise<unknown>) => Promise<boolean>; onDelete: () => void }) {
  const [ids, setIds] = useState<string[]>(() => { const ready = data.models.filter(m => !m.blocked).map(m => m.id); return ready.length > 1 ? ready.filter(id => id !== "offline") : ready; }), [set, setSet] = useState(data.sets.includes("starter") ? "starter" : data.sets[0] ?? ""), [repeats, setRepeats] = useState("1");
  const [cost, setCost] = useState<number | null>(0), [asking, setAsking] = useState(false), body = { caseId: item.id, providerIds: ids, set, repeats: Number(repeats) }, key = JSON.stringify(body);
  useEffect(() => { let on = true; const b = JSON.parse(key); if (b.providerIds.length) api<{ ceiling: number | null }>("POST", "/compare/estimate", b).then(r => on && setCost(r.ceiling), () => {}); return () => { on = false; }; }, [key]);
  const paid = data.models.some(m => m.paid && ids.includes(m.id)), companies = [...new Set(data.models.filter(m => m.paid && ids.includes(m.id)).map(m => m.company))];
  const run = () => { setAsking(false); void act(() => api("POST", "/compare/runs", { ...body, confirmed: true })); };
  const batches = [...new Set(data.runs.filter(r => r.caseId === item.id).map(r => r.batchId))].reverse();
  return <div className="usage-in"><section><div className="lab-row"><h2 className="t20 w6 grow">{item.title}</h2><span className="tag">{TASK[item.task]}</span><Menu label="Case options" items={[{ label: "Delete case", icon: "trash", danger: true, run: onDelete }]} /></div>
      <p className="case-text">{item.message}</p>
      <details><summary>{item.cards.length === 1 ? "1 story fact" : `${item.cards.length} story facts`}{item.notes && " and what to look for"}</summary>{item.notes && <p className="notice quiet">{item.notes}</p>}<ul className="link-list">{item.cards.map((c, i) => <li key={i}><span><strong>{c.title}</strong> <span className="c2">{c.body}</span></span><span className="c2 t12">{KIND[c.kind].name}, {c.status}{c.secret && ", hidden"}</span></li>)}</ul></details></section>
    <section className="setup"><div className="choices">{data.models.map(m => <label key={m.id} className="choice"><input type="checkbox" checked={ids.includes(m.id)} disabled={!!m.blocked} onChange={e => setIds(e.target.checked ? [...ids, m.id] : ids.filter(x => x !== m.id))} /><span className="grow"><strong>{m.name}</strong><span className="c2 t12">{m.paid ? m.company : m.id === "offline" ? "Free. Use it to try this page." : "No separate charge"}</span></span>{m.blocked && <span className="tag dash">{m.blocked}</span>}</label>)}</div>
      <div className="bar wrap"><label className="field inline">Instructions<select className="inp" value={set} onChange={e => setSet(e.target.value)}>{data.sets.map(x => <option key={x}>{x}</option>)}</select></label>
        <span className="bar"><span className="c2 t12">Answers from each</span><Seg label="Answers from each" value={repeats} onChange={setRepeats} options={[["1", "1"], ["2", "2"], ["3", "3"]]} /></span><span className="grow" />
        <span className="c2">{!ids.length ? "" : cost === null ? "Price unknown" : paid ? `At most ${usd(cost)}` : "No separate charge"}</span><button className="btn p" disabled={!ids.length || cost === null} onClick={() => paid ? setAsking(true) : run()}>Run</button></div></section>
    {batches.map(b => <Batch key={b} id={b} runs={data.runs.filter(r => r.batchId === b)} data={data} act={act} />)}
    {asking && <Modal title="Send this case?" onClose={() => setAsking(false)}><p>This sends the message {item.cards.length > 0 && ` and ${item.cards.length === 1 ? "1 story fact" : `${item.cards.length} story facts`}`} to {companies.join(" and ")}. It can cost at most {usd(cost ?? 0)}.</p><div className="bar end"><button className="btn" onClick={() => setAsking(false)}>Cancel</button><button className="btn p" onClick={run}>Send and pay</button></div></Modal>}</div>;
}
function Batch({ id, runs, data, act }: { id: string; runs: CompareRun[]; data: Data; act: (w: () => Promise<unknown>) => Promise<boolean> }) {
  const busy = runs.some(r => r.status === "queued" || r.status === "running"), shown = runs[0].shown, left = runs.filter(r => r.status === "done" && !r.ratedAt).length;
  return <section aria-label={`Answers from ${when(runs[0].createdAt)}`}><header className="lab-row"><h3 className="t14 w6">{when(runs[0].createdAt)}</h3><span className="c2 t12 grow">{busy ? "Answering…" : shown ? `Instructions “${runs[0].instructionSet}”, version ${runs[0].instructionHash}` : `Rate ${left === 1 ? "the last answer" : `${left} answers`} to see who wrote them`}</span>
      {busy ? <button className="btn sm" onClick={() => void act(() => api("POST", `/compare/batches/${id}/stop`))}>Stop</button> : !shown && <button className="btn sm q" onClick={() => void act(() => api("POST", `/compare/batches/${id}/reveal`))}>Show names now</button>}</header>
    <div className="answers">{runs.map(r => <article key={r.id} className="answer"><header className="lab-row"><strong className="t14">Answer {r.label}</strong>{r.shown && <span className="tag">{data.models.find(m => m.id === r.provider)?.name ?? r.provider}</span>}</header>
      {r.shown && <p className="c2 t12">{[r.ms !== null && `${(r.ms / 1000).toFixed(1)} s`, r.costState === "unconfirmed" ? "cost not confirmed" : r.cost ? usd(r.cost) : null, r.outputTokens !== null && `${r.outputTokens} tokens out${r.reasoningTokens ? `, ${r.reasoningTokens} of them thinking` : ""}`, !r.blind && "names were shown before rating"].filter(Boolean).join(", ")}</p>}
      {r.status === "queued" ? <p className="c2">Waiting…</p> : r.status === "running" ? <p className="c2" role="status">Answering…</p> : r.status === "cancelled" ? <p className="c2">Stopped.</p> : r.status === "failed" ? <p className="bad-text">{r.error}</p> : r.reply && <>
        <p className="answer-text">{r.reply.text || "No readable answer."}</p>{r.reply.proposals.map(p => <div key={p.id} className="proposal"><span className="lab-row"><span className="tag">{p.type === "card" ? KIND[p.kind].name : p.type === "revise" ? "Change" : "Picture sequence"}</span><strong>{p.title}</strong></span>{p.type === "sequence" ? <Beats beats={p.beats} /> : <p className="c2 full">{p.body}</p>}</div>)}
        {r.reply.problems.map(x => <p key={x} className="c2 t12">{x}</p>)}<Rating key={String(r.ratedAt)} run={r} act={act} /></>}</article>)}</div></section>;
}
function Rating({ run: r, act }: { run: CompareRun; act: (w: () => Promise<unknown>) => Promise<boolean> }) {
  const [scores, setScores] = useState<Record<string, number | null>>(r.scores ?? {}), [accepted, setAccepted] = useState<string>(r.accepted === null ? "" : r.accepted ? "yes" : "no"), [notes, setNotes] = useState(r.notes ?? "");
  return <form className="rating" onSubmit={e => { e.preventDefault(); void act(() => api("POST", `/compare/runs/${r.id}/rate`, { scores, accepted: accepted === "yes", notes })); }}>
    {SCORES.map(x => <fieldset key={x.id}><legend className="sr">{x.name}, 1 to 5</legend><div className="score"><span className="t12 c2" aria-hidden="true">{x.name}</span><span className="seg">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`${x.name}: ${n}`} aria-pressed={scores[x.id] === n} onClick={() => setScores({ ...scores, [x.id]: scores[x.id] === n ? null : n })}>{n}</button>)}</span></div></fieldset>)}
    <div className="score"><span className="t12 c2">Would you use it?</span><Seg label="Would you use it?" value={accepted} onChange={setAccepted} options={[["yes", "Yes"], ["no", "No"]]} /></div>
    <textarea className="inp" rows={2} aria-label="Notes" placeholder="Notes" maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} /><button className="btn" disabled={!accepted}>{r.ratedAt ? "Update rating" : "Save rating"}</button></form>;
}
function Totals({ list, names }: { list: CompareSummary[]; names: Map<string, string> }) {
  if (!list.length) return <div className="empty"><h2 className="t16 w6">No results yet</h2><p className="c2">Totals appear once you’ve rated a round.</p></div>;
  const n = (v: number | null, f: (x: number) => string) => v === null ? "–" : f(v), of = (a: number, b: number) => b ? `${a} of ${b}` : "–";
  const rows: [string, (s: CompareSummary) => string][] = [["Answers finished", s => of(s.finished, s.answers)], ["Correct format first time", s => of(s.valid, s.answers)], ["Rated", s => String(s.rated)], ["You would use", s => of(s.accepted, s.rated)],
    ...SCORES.map(x => [x.name, (s: CompareSummary) => n(s.scores[x.id], v => v.toFixed(1))] as [string, (s: CompareSummary) => string]), ["Typical time", s => n(s.ms, v => `${(v / 1000).toFixed(1)} s`)], ["Typical length, in tokens", s => n(s.outputTokens, v => String(Math.round(v)))], ["Thinking, in tokens", s => n(s.reasoningTokens, v => String(Math.round(v)))],
    ["Total cost", s => s.costUnknown ? "Not all confirmed" : usd(s.cost)], ["Cost for each one you would use", s => n(s.perAccepted, usd)]];
  return <div className="usage-in"><p className="c2">Each column is one model with one version of the instructions. Failed answers count. A few answers are not enough to choose a winner.</p><div className="table-room thin"><table className="totals"><thead><tr><th><span className="sr">Measure</span></th>{list.map(s => <th key={s.provider + s.set + s.hash} scope="col"><strong>{names.get(s.provider) ?? s.provider}</strong><br />{s.set}, {s.hash}</th>)}</tr></thead>
    <tbody>{rows.map(([name, f]) => <tr key={name}><th scope="row">{name}</th>{list.map(s => <td key={s.provider + s.set + s.hash}>{f(s)}</td>)}</tr>)}</tbody></table></div></div>;
}
type Fact = CompareCase["cards"][number];
function AddCase({ onClose, onSave }: { onClose: () => void; onSave: (c: Omit<CompareCase, "id" | "createdAt">) => void }) {
  const [title, setTitle] = useState(""), [task, setTask] = useState<string>("story"), [message, setMessage] = useState(""), [notes, setNotes] = useState(""), [cards, setCards] = useState<Fact[]>([]);
  const change = (i: number, part: Partial<Fact>) => setCards(cards.map((c, n) => n === i ? { ...c, ...part } : c));
  return <Modal title="New case" onClose={onClose} wide><form className="stack" onSubmit={e => { e.preventDefault(); onSave({ title, task, message, notes, cards }); }}>
    <div className="grid2"><label className="field">Name<input className="inp" autoFocus required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><label className="field">Kind of task<select className="inp" value={task} onChange={e => setTask(e.target.value)}>{TASKS.map(t => <option key={t} value={t}>{TASK[t]}</option>)}</select></label></div>
    <label className="field">Message to the model<textarea className="inp" rows={4} required maxLength={20000} value={message} onChange={e => setMessage(e.target.value)} /></label>
    {cards.map((c, i) => <div key={i} className="scene-text fact"><div className="bar wrap"><select className="inp" aria-label="Kind of fact" value={c.kind} onChange={e => change(i, { kind: e.target.value as CardKind })}>{CARD_KINDS.map(k => <option key={k} value={k}>{KIND[k].name}</option>)}</select><input className="inp grow" required aria-label="Fact title" placeholder="Title" value={c.title} onChange={e => change(i, { title: e.target.value })} />
      <Seg label="Status" value={c.status} onChange={status => change(i, { status })} options={[["idea", "Idea"], ["canon", "Canon"]]} /><button type="button" className="btn q ic" aria-label="Remove fact" onClick={() => setCards(cards.filter((_, n) => n !== i))}><Icon name="x" /></button></div>
      <textarea className="inp" rows={2} required aria-label="Fact text" placeholder="What the model should know" value={c.body} onChange={e => change(i, { body: e.target.value })} /><label className="check"><input type="checkbox" checked={c.secret} onChange={e => change(i, { secret: e.target.checked })} />The main character doesn’t know this</label></div>)}
    <button type="button" className="btn" onClick={() => setCards([...cards, { kind: "character", title: "", body: "", status: "canon", secret: false }])}><Icon name="plus" />Add a story fact</button>
    <label className="field">What a good answer does. Only you see this.<textarea className="inp" rows={2} maxLength={8000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
    <div className="bar end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn p">Add case</button></div></form></Modal>;
}
