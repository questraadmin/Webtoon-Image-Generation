"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { clamp, layoutStrip, letterOrigin, STRIP_WIDTH, TONES, type Strip } from "../domain/strip.ts";
import type { Asset } from "../domain/types.ts";
import { assetUrl } from "./client.ts";
import { letterBounds } from "./paint.ts";

/**
 * The whole scroll at once. Long gaps, bursts of small pictures and big reveals
 * show up as a rhythm here long before they do at reading size.
 * It repeats what the chapter list and scrolling already offer, so it is hidden from assistive tech.
 */
export function ChapterMap({ strip, assets, stage, scale, selected }: { strip: Strip; assets: Asset[]; stage: RefObject<HTMLDivElement | null>; scale: number; selected?: string }) {
  const layout = layoutStrip(strip), root = useRef<HTMLDivElement>(null), [seen, setSeen] = useState({ top: 0, size: 0, room: 0 });
  useEffect(() => {
    const box = stage.current, el = root.current;
    if (!box || !el) return;
    const read = () => { const at = box.querySelector<HTMLElement>(".strip"); if (at) setSeen({ top: (box.scrollTop - offset(at, box)) / scale, size: box.clientHeight / scale, room: el.clientHeight }); };
    const watch = new ResizeObserver(read);
    read(); watch.observe(el); watch.observe(box); box.addEventListener("scroll", read, { passive: true });
    return () => { watch.disconnect(); box.removeEventListener("scroll", read); };
  }, [stage, scale, layout.height]);
  const k = seen.room ? clamp(seen.room / layout.height, 26 / STRIP_WIDTH, 52 / STRIP_WIDTH) : 0, spare = seen.room - layout.height * k;
  // Too long to fit: stay legible and slide with the reader. Short enough: sit in the middle.
  const shift = spare >= 0 ? spare / 2 : clamp(seen.room / 2 - (seen.top + seen.size / 2) * k, spare, 0);
  function jump(e: React.PointerEvent) {
    const box = stage.current!, el = e.currentTarget as HTMLElement, at = box.querySelector<HTMLElement>(".strip")!, start = el.getBoundingClientRect().top;
    const to = (ev: { clientY: number }) => { box.scrollTop = (ev.clientY - start) / k * scale + offset(at, box) - box.clientHeight / 2; };
    e.preventDefault(); to(e);
    const stop = () => { removeEventListener("pointermove", to); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); };
    addEventListener("pointermove", to); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
  }
  const top = Math.max(0, seen.top), bottom = Math.min(layout.height, seen.top + seen.size);
  return <div className="map-rail" ref={root} aria-hidden="true">{k > 0 && <div className="map" title="Whole chapter" style={{ width: STRIP_WIDTH * k, height: layout.height * k, transform: `translateY(${shift}px)` }} onPointerDown={jump}>
    {strip.sequences.map(q => { const at = layout.sequences[q.id]; return <i key={q.id} style={{ top: at.y * k, height: at.h * k, width: "100%", background: q.background }}>
      {q.panels.map(p => { const b = at.panels[p.id], a = assets.find(x => x.id === p.assetId); return <i key={p.id} className={selected === p.id ? "on" : undefined} style={{ left: b.x * k, top: b.y * k, width: b.w * k, height: b.h * k, background: a ? `center/cover url(${assetUrl(a.id)})` : TONES[p.tone] }} />; })}
      {q.letters.map(l => { const o = letterOrigin(l, at.panels), b = letterBounds(l); return <i key={l.id} className="say" style={{ left: o.x * k, top: o.y * k, width: b.boxW * k, height: Math.max(2, b.boxH * k) }} />; })}</i>; })}
    {seen.size > 0 && <i className="here" style={{ top: top * k, height: Math.max(4, (bottom - top) * k) }} />}</div>}</div>;
}
const offset = (el: HTMLElement, box: HTMLElement) => el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
