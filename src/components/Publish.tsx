"use client";
import Link from "next/link";
import { useState } from "react";
import type { Release, Series } from "../domain/types.ts";
import { api, assetUrl, when } from "./client.ts";
import { ExportDialog } from "./ExportDialog.tsx";
import { useStudio } from "./studio.ts";
import { Icon, Modal } from "./ui.tsx";

/** Simulated publishing: the whole workflow, and nothing leaves this computer. */
export function Publish({ onClose }: { onClose: () => void }) {
  const s = useStudio(), { doc } = s.chapter, chapter = s.chapters.find(c => c.id === s.chapter.id), live = (id: string) => s.releases.find(r => r.chapterId === id && r.endedAt === null), now = chapter && live(chapter.id);
  const [series, setSeries] = useState<Series>(s.project.series), [title, setTitle] = useState(now?.title ?? chapter?.title ?? ""), [note, setNote] = useState(now?.note ?? ""), [busy, setBusy] = useState(false), [exporting, setExporting] = useState(false);
  const panels = doc?.sequences.flatMap(q => q.panels) ?? [], letters = doc?.sequences.flatMap(q => q.letters) ?? [], covers = [...new Set(panels.flatMap(p => p.assetId ?? []))].slice(0, 16), grey = panels.filter(p => !p.assetId).length, open = panels.filter(p => p.assetId && !p.approved).length, blank = letters.filter(l => !l.text.trim()).length;
  const checks: [boolean, string, string][] = [[panels.length > 0 && !grey, "Every picture is drawn", grey ? `${grey} ${grey === 1 ? "picture isn’t" : "pictures aren’t"} drawn yet` : "There are no pictures yet"], [!open, "You’ve approved every picture", `${open} ${open === 1 ? "picture isn’t" : "pictures aren’t"} approved. You can still publish`], [!blank, "No empty bubbles", `${blank} ${blank === 1 ? "bubble is" : "bubbles are"} empty`], [!!series.logline.trim(), "It has a one-line hook", "Add a line that makes someone tap"]];
  const saveSeries = () => JSON.stringify(series) === JSON.stringify(s.project.series) ? Promise.resolve() : api("PATCH", s.path, { series });
  async function publish() {
    setBusy(true);
    if (await s.chapter.flush()) { const done = await s.act(async () => { await saveSeries(); return api<Release[]>("POST", `${s.path}/chapters/${chapter!.id}/publish`, { title, note }); }); if (done) s.toast(now ? "Updated. Readers see the new version." : "Published in practice mode. Only this computer can see it."); }
    setBusy(false);
  }
  const takeDown = (id: string) => void s.act(() => api("POST", `${s.path}/chapters/${id}/unpublish`)).then(() => s.toast("Taken down. Your chapter is unchanged."));
  const changed = !!now && !!chapter && chapter.rev !== now.chapterRev;
  if (exporting) return <ExportDialog sequenceId={null} onClose={() => setExporting(false)} />;
  return <Modal wide title="Share" onClose={() => { void s.act(saveSeries); onClose(); }}>
    <div className="notice quiet"><span className="sim">Simulated</span><span className="grow">Practise the whole thing. Nothing leaves this computer.</span></div>
    <div className="ref-detail"><div className="stack"><h3 className="t14 w6">The series</h3><p className="t20 w6">{s.project.title}</p>
        <label className="field">One line that makes someone tap<textarea className="inp" rows={2} maxLength={400} value={series.logline} onChange={e => setSeries({ ...series, logline: e.target.value })} /></label>
        <div className="grid2"><label className="field">Genre<input className="inp" maxLength={80} value={series.genre} onChange={e => setSeries({ ...series, genre: e.target.value })} /></label><label className="field">For<select className="inp" value={series.audience} onChange={e => setSeries({ ...series, audience: e.target.value })}><option value="">Choose</option><option>Everyone</option><option>Teen</option><option>Mature</option></select></label></div>
        {covers.length > 0 && <div className="field">Cover<div className="covers thin">{covers.map((id, i) => <button key={id} type="button" aria-label={`Use picture ${i + 1} as the cover`} aria-pressed={series.coverAssetId === id} onClick={() => setSeries({ ...series, coverAssetId: id })}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl(id)} alt="" /></button>)}</div></div>}</div>
      <div className="stack"><h3 className="t14 w6">This chapter</h3><label className="field">Chapter title<input className="inp" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><label className="field">A note to readers<input className="inp" maxLength={500} placeholder="Optional" value={note} onChange={e => setNote(e.target.value)} /></label>
        <ul className="checks" aria-label="Before you publish" style={{ fontSize: 13, lineHeight: "20px" }}>{checks.map(([ok, good, bad]) => <li key={good}><Icon name={ok ? "check" : "alert-triangle"} size={15} />{ok ? good : bad}</li>)}</ul>
        <div className="bar wrap"><button className="btn p lg" disabled={busy || !panels.length || !!grey || !title.trim()} onClick={() => void publish()}>{now ? "Publish the update" : "Publish"}</button>{chapter && <Link className="btn" href={`/read/${s.project.id}?draft=${chapter.id}`} onClick={() => void s.chapter.flush()}><Icon name="eye" />See it as a reader</Link>}</div>
        {changed && <p className="c2 t12">You’ve changed this chapter since publishing. Readers still see the earlier version.</p>}</div></div>
    <section className="sub"><h3 className="t14 w6">Chapters</h3><ul className="chapters">{s.chapters.map(c => { const r = live(c.id), was = s.releases.some(x => x.chapterId === c.id); return <li key={c.id}><span className="grow"><strong>{r?.title ?? c.title}</strong><span className={"state " + (r ? r.chapterRev === c.rev ? "live" : "old" : "")} style={{ display: "flex" }}>{r ? r.chapterRev === c.rev ? `Published ${when(r.at)}` : "Published, with newer changes in your draft" : was ? "Taken down" : "Private draft"}</span></span>
      {c.id !== s.chapter.id && <button className="btn sm" onClick={() => { void s.openChapter(c.id); onClose(); s.go("workshop"); }}>Open</button>}{r && <button className="btn sm" onClick={() => takeDown(c.id)}>Take down</button>}</li>; })}</ul>
      <div className="bar wrap">{s.releases.some(r => r.endedAt === null) && <Link className="btn" href={`/read/${s.project.id}`}><Icon name="book-2" />Open the series page</Link>}<button className="btn" disabled={!panels.length} onClick={() => setExporting(true)}><Icon name="download" />Download the pictures</button></div></section>
  </Modal>;
}
