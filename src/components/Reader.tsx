"use client";
import { useEffect, useRef, useState } from "react";
import { layoutStrip, STRIP_WIDTH } from "../domain/strip.ts";
import { StripView } from "./StripView.tsx";
import { useStudio } from "./studio.ts";
import { Icon, Seg } from "./ui.tsx";

const SIZES = { small: [360, 740], phone: [390, 844], large: [430, 932], tablet: [768, 1024] } as const;

function readingProgress(el: HTMLElement) {
  const end = el.scrollHeight - el.clientHeight;
  return end > 0 ? Math.round(Math.min(1, Math.max(0, el.scrollTop / end)) * 100) : 100;
}

export function Reader() {
  const s = useStudio(), doc = s.chapter.doc, room = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), [size, setSize] = useState<keyof typeof SIZES | "window">("phone");
  const [space, setSpace] = useState({ w: 0, h: 0 }), [progress, setProgress] = useState(0), placed = useRef(false);
  useEffect(() => { const el = room.current!, watch = new ResizeObserver(() => setSpace({ w: el.clientWidth, h: el.clientHeight })); watch.observe(el); return () => watch.disconnect(); }, []);
  const [w, h] = size === "window" ? [Math.min(space.w, 800), space.h] : [Math.max(0, Math.min(space.w - 20, SIZES[size][0])), Math.max(0, Math.min(space.h - 20, SIZES[size][1]))], scale = w / STRIP_WIDTH;
  const layout = doc ? layoutStrip(doc) : null, index = s.chapters.findIndex(c => c.id === s.chapter.id), next = s.chapters[index + 1];
  const hasPictures = doc?.sequences.some(q => q.panels.length) ?? false;
  useEffect(() => {
    const frame = requestAnimationFrame(() => setProgress(hasPictures && scale > 0 && box.current ? readingProgress(box.current) : 0));
    return () => cancelAnimationFrame(frame);
  }, [doc, hasPictures, scale, h]);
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
    <div className="reader-bar"><Seg label="Screen size" value={size} onChange={setSize} options={[["small", "Small phone"], ["phone", "Phone"], ["large", "Large phone"], ["tablet", "Tablet"], ["window", "Window"]]} /><span className="grow" />
      <span className="c2 t12">{progress}% read</span><button className="btn" onClick={back}><Icon name="pencil" />Edit this part</button></div>
    <progress className="read-progress" aria-label="Chapter reading progress" value={progress} max={100} />
    <div className="reader-room" ref={room}><div className={"phone" + (size === "window" ? " bare" : "")} style={{ width: w, height: h }}>
      <div ref={box} className="phone-scroll" tabIndex={0} role="region" aria-label="Chapter preview" onScroll={e => setProgress(hasPictures ? readingProgress(e.currentTarget) : 0)}>
        {doc && scale > 0 && (hasPictures ? <><StripView strip={doc} assets={s.assets} scale={scale} />
          <div className="read-end"><p>End of {s.chapters[index]?.title}</p>{next && <button className="btn" onClick={() => { void s.openChapter(next.id); box.current!.scrollTop = 0; }}>Next: {next.title}</button>}</div></>
          : <div className="empty"><p>There’s nothing to read yet.</p><button className="btn" onClick={() => s.go("workshop")}>Open Workshop</button></div>)}
      </div></div></div></main>;
}
