"use client";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { layoutStrip, letterOrigin, STRIP_WIDTH, TONES, type Letter, type Panel, type Sequence, type SequenceLayout, type Strip } from "../domain/strip.ts";
import type { Asset } from "../domain/types.ts";
import { assetUrl } from "./client.ts";
import { letterBounds, loadFonts, paintFx, paintLetter } from "./paint.ts";

export function useFonts() {
  const [ready, setReady] = useState(false);
  useEffect(() => { let on = true; void loadFonts().finally(() => { if (on) setReady(true); }); return () => { on = false; }; }, []);
  return ready;
}
function Painted({ w, h, scale, draw, label }: { w: number; h: number; scale: number; draw: (ctx: CanvasRenderingContext2D) => void; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, ratio = Math.min(3, scale * devicePixelRatio);
    c.width = Math.max(1, Math.ceil(w * ratio)); c.height = Math.max(1, Math.min(16000, Math.ceil(h * ratio)));
    const ctx = c.getContext("2d")!; ctx.scale(ratio, c.height / h); draw(ctx);
  });
  return <canvas ref={ref} role={label === undefined ? undefined : "img"} aria-label={label} aria-hidden={label === undefined || undefined} style={{ width: w * scale, height: h * scale }} />;
}
export const LetterView = memo(function LetterView({ letter, scale, fonts }: { letter: Letter; scale: number; fonts: boolean }) {
  void fonts; // Repaint and re-measure once the lettering fonts arrive.
  const b = letterBounds(letter);
  return <div className="letter-ink" style={{ left: b.left * scale, top: b.top * scale }}>
    <Painted w={b.w} h={b.h} scale={scale} label={letter.text} draw={ctx => { ctx.translate(-b.left, -b.top); paintLetter(ctx, letter); }} /></div>;
});
export const PictureView = memo(function PictureView({ panel: p, assets, scale, notes }: { panel: Panel; assets: Map<string, Asset>; scale: number; notes?: string }) {
  const front = p.breakout && assets.get(p.breakout.frontId), asset = (front && assets.get(p.breakout!.backId)) ?? assets.get(p.assetId ?? "");
  const k = asset ? Math.max(p.w / asset.width, p.h / asset.height) * p.crop.zoom : 1;
  const left = asset ? (p.w - asset.width * k) * p.crop.x * scale : 0, top = asset ? (p.h - asset.height * k) * p.crop.y * scale : 0;
  return <><div className="picture" style={{ borderRadius: p.radius * scale, background: asset ? undefined : TONES[p.tone] }}>
    {asset ? /* eslint-disable-next-line @next/next/no-img-element */
      <img src={assetUrl(asset.id)} alt={p.alt} draggable={false} loading="lazy" style={{ width: asset.width * k * scale, height: asset.height * k * scale,
        left, top }} />
      : notes !== undefined && <span className="picture-note">{notes}</span>}
    {p.fx !== "none" && <div className="cover-all"><Painted w={p.w} h={p.h} scale={scale} draw={ctx => paintFx(ctx, p.w, p.h, p.fx, p.fxAmount)} /></div>}
    {p.border > 0 && <div className="cover-all" style={{ border: `${p.border * scale}px solid #111113`, borderRadius: p.radius * scale }} />}
  </div>
    {/* The figure sits on its own layer, taller than the frame, so it can step out of the top. */}
    {front && asset && <div className="front" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={assetUrl(front.id)} alt="" draggable={false} style={{ width: asset.width * k * scale, left, bottom: p.h * scale - top - asset.height * k * scale }} /></div>}</>;
});

export type Slots = {
  panel?: (p: Panel, index: number, seq: Sequence, picture: ReactNode) => ReactNode;
  letter?: (l: Letter, seq: Sequence, ink: ReactNode) => ReactNode;
  sequence?: (seq: Sequence, layout: SequenceLayout, index: number) => ReactNode;
};
/** The strip itself. The editor adds handles through slots; the reader shows it as it is. */
export function StripView({ strip, assets, scale, slots = {}, notes }: { strip: Strip; assets: Asset[]; scale: number; slots?: Slots; notes?: boolean }) {
  const fonts = useFonts();
  const layout = layoutStrip(strip), byId = useMemo(() => new Map(assets.map(a => [a.id, a])), [assets]);
  return <div className="strip" style={{ width: STRIP_WIDTH * scale, height: layout.height * scale }}>
    {strip.sequences.map((seq, n) => { const at = layout.sequences[seq.id];
      return <section key={seq.id} data-sequence={seq.id} aria-label={seq.title} style={{ top: at.y * scale, height: at.h * scale, background: seq.background }}>
        <div className="clip">{!slots.panel && seq.panels.map(p => { const b = at.panels[p.id];
          return <div key={p.id} className="placed" style={{ left: b.x * scale, top: b.y * scale, width: b.w * scale, height: b.h * scale }}><PictureView panel={p} assets={byId} scale={scale} /></div>; })}</div>
        {slots.panel && seq.panels.map((p, i) => { const b = at.panels[p.id];
          return <div key={p.id} className="placed" style={{ left: b.x * scale, top: b.y * scale, width: b.w * scale, height: b.h * scale }}>
            {slots.panel!(p, i, seq, <PictureView panel={p} assets={byId} scale={scale} notes={notes ? p.brief : undefined} />)}</div>; })}
        {seq.letters.map(l => { const o = letterOrigin(l, at.panels), ink = <LetterView letter={l} scale={scale} fonts={fonts} />;
          return <div key={l.id} className="placed letter" style={{ left: o.x * scale, top: o.y * scale }}>{slots.letter ? slots.letter(l, seq, ink) : ink}</div>; })}
        {slots.sequence?.(seq, at, n)}
      </section>; })}
  </div>;
}
