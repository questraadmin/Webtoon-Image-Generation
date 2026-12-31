"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { layoutStrip, STRIP_WIDTH } from "../domain/strip.ts";
import { StripView } from "./StripView.tsx";
import { useStudio } from "./studio.ts";
import { Icon, Seg } from "./ui.tsx";
import { Expandable } from "./ReadPage.tsx";

const SIZES = { small: [360, 740], phone: [390, 844], large: [430, 932], tablet: [768, 1024] } as const;

export function Reader() {
  const s = useStudio(), doc = s.chapter.doc, room = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), [size, setSize] = useState<keyof typeof SIZES | "window">("phone"), [as, setAs] = useState<"reader" | "creator">("reader");
  const [space, setSpace] = useState({ w: 0, h: 0 }), [progress, setProgress] = useState(0), placed = useRef(false);
  useEffect(() => { const el = room.current!, watch = new ResizeObserver(() => setSpace({ w: el.clientWidth, h: el.clientHeight })); watch.observe(el); return () => watch.disconnect(); }, []);
  const [w, h] = size === "window" || space.w < 500 ? [Math.min(space.w, 800), space.h] : [Math.max(0, Math.min(space.w - 20, SIZES[size][0])), Math.max(0, Math.min(space.h - 20, SIZES[size][1]))], scale = w / STRIP_WIDTH;
  const layout = doc ? layoutStrip(doc) : null, index = s.chapters.findIndex(c => c.id === s.chapter.id), next = s.chapters[index + 1];
  // Start where the creator was working.
  useEffect(() => {
    if (placed.current || !doc || !layout || !scale || !box.current) return;
    placed.current = true;
    const q = doc.sequences.find(x => x.id === s.selection?.id || x.panels.some(p => p.id === s.selection?.id) || x.letters.some(l => l.id === s.selection?.id));
    if (q) box.current.scrollTop = (layout.sequences[q.id].y + (layout.sequences[q.id].panels[s.selection!.id]?.y ?? 0)) * scale;
  });
  const back = () => {
    if (doc && layout && box.current) {
      const y = (box.current.scrollTop + h / 3) / scale, q = doc.sequences.find(x => y < layout.sequences[x.id].y + layout.sequences[x.id].h) ?? doc.sequences.at(-1);
      if (q) { const at = layout.sequences[q.id], p = q.panels.find(x => y < at.y + at.panels[x.id].y + x.h); s.select(p ? { type: "panel", id: p.id } : { type: "sequence", id: q.id }); }
    }
    s.go("workshop");
  };
  return <main className="reader gp" aria-label="Reader">
    <div className="reader-bar"><Seg label="View as" value={as} onChange={setAs} options={[["reader", "Reader"], ["creator", "Creator"]]} /><span className="size-pick"><Seg label="Screen size" value={size} onChange={setSize} options={[["small", "Small phone"], ["phone", "Phone"], ["large", "Large phone"], ["tablet", "Tablet"], ["window", "Window"]]} /></span><span className="grow" />
      <span className="c2 t12">{progress}% read</span><Link className="btn" aria-label="Read it full screen" href={`/read/${s.project.id}?draft=${s.chapter.id}`} onClick={() => void s.chapter.flush()}><Icon name="player-play" /><span className="share-word">Full screen</span></Link><button className="btn" aria-label="Edit this part" onClick={back}><Icon name="pencil" /><span className="share-word">Edit this part</span></button></div>
    <div className="reader-room" ref={room}><div className={"phone" + (size === "window" ? " bare" : "")} style={{ width: w, height: h }}>
      <div ref={box} className="phone-scroll" tabIndex={0} role="region" aria-label="Chapter preview" onScroll={e => { const el = e.currentTarget, end = el.scrollHeight - el.clientHeight; setProgress(end > 0 ? Math.round(el.scrollTop / end * 100) : 100); }}>
        {doc && scale > 0 && (doc.sequences.some(q => q.panels.length) ? <>{as === "reader" ? <Expandable strip={doc} assets={s.assets} scale={scale} /> : <StripView strip={doc} assets={s.assets} scale={scale} notes slots={{ panel: (p, i, q, picture) => <>{picture}
            <button className="creator-hit" aria-label={`Edit picture ${i + 1} of ${q.title}`} onClick={() => { s.select({ type: "panel", id: p.id }); s.go("workshop"); }} /><span className="creator-tag"><span className="tag">{i + 1}</span><span className="tag">{p.approved ? "Approved" : p.assetId ? "Not approved" : "Not drawn"}</span></span></> }} />}
          <div className="read-end"><p>End of {s.chapters[index]?.title}</p>{next && <button className="btn" onClick={() => { void s.openChapter(next.id); box.current!.scrollTop = 0; }}>Next: {next.title}</button>}</div></>
          : <div className="empty"><p>There’s nothing to read yet.</p><button className="btn" onClick={() => s.go("workshop")}>Open Workshop</button></div>)}
      </div></div></div></main>;
}
