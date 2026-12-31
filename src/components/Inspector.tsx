"use client";
import { layoutSequence, letterOrigin, mapLetter, mapPanel, mapSequence, STRIP_WIDTH, type Letter, type LetterKind, type Panel, type Sequence } from "../domain/strip.ts";
import { api } from "./client.ts";
import { useStudio } from "./studio.ts";
import { Icon, Num, Seg } from "./ui.tsx";

export function Inspector({ sequence: q, picked: p, letter: l, onDelete }: { sequence: Sequence | null; picked: Panel | null; letter: Letter | null; onDelete: () => void }) {
  const s = useStudio(), { commit } = s.chapter;
  if (l && q) {
    const set = (x: Partial<Letter>, tag = "") => commit(d => mapLetter(d, l.id, o => ({ ...o, ...x })), tag && tag + l.id);
    const attach = (panelId: string | null) => { const boxes = layoutSequence(q).panels, now = letterOrigin(l, boxes), to = panelId ? boxes[panelId] : { x: 0, y: 0 }; set({ panelId, x: now.x - to.x, y: now.y - to.y }); };
    return <div className="inspect thin"><h2 className="t14 w6">Lettering</h2>
      <label className="field">Words<textarea className="inp" rows={4} maxLength={2000} value={l.text} onChange={e => set({ text: e.target.value }, "text")} /></label>
      <label className="field">Kind<select className="inp" value={l.kind} onChange={e => { const kind = e.target.value as LetterKind; set({ kind, tail: kind === "speech" || kind === "thought" ? l.tail ?? { x: 170, y: 190 } : null }); }}><option value="speech">Speech</option><option value="thought">Inner thought</option><option value="narration">Narration</option><option value="sfx">Sound effect</option></select></label>
      <div className="grid2"><Num label="Text size" min={8} max={400} value={l.size} onChange={size => set({ size }, "size")} /><Num label="Width" min={60} max={1600} value={l.w} onChange={w => set({ w }, "w")} /><Num label="Tilt" min={-180} max={180} value={l.rotate} onChange={rotate => set({ rotate }, "rot")} /></div>
      <div className="bar wrap"><Seg label="Tone" value={l.tone} onChange={tone => set({ tone })} options={[["light", "Light"], ["dark", "Dark"]]} /><Seg label="Align" value={l.align} onChange={align => set({ align })} options={[["center", "Centre"], ["left", "Left"]]} /></div>
      {(l.kind === "speech" || l.kind === "thought") && <label className="check"><input type="checkbox" checked={!!l.tail} onChange={e => set({ tail: e.target.checked ? { x: l.w / 2, y: 190 } : null })} /><span>Points at a speaker</span></label>}
      <label className="field">Moves with<select className="inp" value={l.panelId ?? ""} onChange={e => attach(e.target.value || null)}><option value="">The sequence</option>{q.panels.map((x, i) => <option key={x.id} value={x.id}>Picture {i + 1}</option>)}</select></label>
      <button className="btn danger" onClick={onDelete}><Icon name="trash" />Delete lettering</button></div>;
  }
  if (p) {
    const set = (x: Partial<Panel>, tag = "") => commit(d => mapPanel(d, p.id, o => ({ ...o, ...x })), tag && tag + p.id), a = s.assets.find(x => x.id === p.assetId);
    return <div className="inspect thin"><h2 className="t14 w6">Picture</h2>
      <label className="field">What it shows<textarea className="inp" rows={4} maxLength={4000} value={p.brief} onChange={e => set({ brief: e.target.value }, "brief")} /></label>
      <fieldset disabled={p.locked}><div className="grid2"><Num label="Space above" min={-8000} max={8000} value={p.gap} onChange={gap => set({ gap }, "gap")} /><Num label="From left" min={-1600} max={1600} value={p.x} onChange={x => set({ x }, "x")} /><Num label="Width" min={40} max={4000} value={p.w} onChange={w => set({ w }, "w")} /><Num label="Height" min={40} max={20000} value={p.h} onChange={h => set({ h }, "h")} /></div>
        <div className="bar wrap"><button className="btn sm" onClick={() => set({ x: 0, w: STRIP_WIDTH })}>Full width</button><button className="btn sm" disabled={!a} onClick={() => a && set({ h: Math.round(p.w * a.height / a.width), crop: { zoom: 1, x: .5, y: .5 } })}>Show the whole picture</button></div>
        <label className="field">Effect<select className="inp" value={p.fx} onChange={e => set({ fx: e.target.value as Panel["fx"] })}><option value="none">None</option><option value="speed">Speed lines</option><option value="focus">Focus lines</option><option value="fade-top">Fade from black</option><option value="fade-bottom">Fade to black</option><option value="darken">Darken</option></select></label>
        {p.fx !== "none" && <label className="field">Strength<input type="range" min={0} max={1} step={.05} value={p.fxAmount} onChange={e => set({ fxAmount: Number(e.target.value) }, "fx")} /></label>}
        <div className="grid2"><Num label="Border" min={0} max={40} value={p.border} onChange={border => set({ border }, "border")} /><Num label="Round corners" min={0} max={400} value={p.radius} onChange={radius => set({ radius }, "radius")} /></div></fieldset>
      {p.takeId && s.drawing.takes.some(t => t.id === p.takeId && t.source === "simulated") && <label className="check"><input type="checkbox" checked={!!p.breakout} disabled={p.locked} onChange={e => { if (!e.target.checked) { set({ breakout: null }); return; }
        void s.act(() => api<NonNullable<Panel["breakout"]>>("POST", `${s.path}/takes/${p.takeId}/layers`, {})).then(breakout => { if (breakout) set({ breakout }); }); }} /><span>Let the figure step out of the frame<span className="c2 t12">Give the space above it at least 100 so there’s somewhere to go.</span></span></label>}
      <label className="field">Description for screen readers<input className="inp" maxLength={1000} value={p.alt} onChange={e => set({ alt: e.target.value }, "alt")} /></label></div>;
  }
  if (q) {
    const set = (x: Partial<Sequence>, tag = "") => commit(d => mapSequence(d, q.id, o => ({ ...o, ...x })), tag && tag + q.id), scene = s.cards.find(c => c.id === q.sceneId);
    const move = (by: number) => commit(d => { const list = d.sequences.slice(), i = list.findIndex(x => x.id === q.id), j = i + by; if (j < 0 || j >= list.length) return d; [list[i], list[j]] = [list[j], list[i]]; return { ...d, sequences: list }; });
    return <div className="inspect thin"><h2 className="t14 w6">Sequence</h2>
      <label className="field">Title<input className="inp" maxLength={200} value={q.title} onChange={e => set({ title: e.target.value }, "title")} /></label>
      <label className="field">Written scene<select className="inp" value={q.sceneId ?? ""} onChange={e => set({ sceneId: e.target.value || null })}><option value="">None</option>{s.cards.filter(c => c.kind === "scene").map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      {scene && <div className="scene-text"><p>{scene.body}</p><button className="btn sm" onClick={() => s.editCard(scene)}>Open scene</button></div>}
      <div className="grid2"><Num label="Space after" min={0} max={20000} value={q.end} onChange={end => set({ end }, "end")} /><label className="num"><span>Background</span><input type="color" className="inp" value={q.background} onChange={e => set({ background: e.target.value }, "bg")} /></label></div>
      <div className="bar wrap"><button className="btn sm" onClick={() => move(-1)}><Icon name="arrow-up" />Earlier</button><button className="btn sm" onClick={() => move(1)}><Icon name="arrow-down" />Later</button></div>
      <button className="btn danger" onClick={onDelete}><Icon name="trash" />Delete sequence</button></div>;
  }
  return <div className="inspect"><p className="c2">Select a picture, a line of lettering or a sequence to change it.</p></div>;
}
