"use client";
import { getStroke } from "perfect-freehand";
import { useRef, useState, type PointerEvent } from "react";
import { Icon, Modal, Seg } from "./ui.tsx";

type Point = [number, number, number];
type Stroke = { points: Point[]; color: string; size: number; pressure: boolean };
const PAPER = "#f4efe3", WIDTH = 800, HEIGHT = 900;
const INKS = [["Graphite", "#292c34"], ["Red", "#b3493c"], ["Blue", "#386ba9"]] as const;
const SIZES = [["4", "Fine"], ["10", "Medium"], ["24", "Broad"]] as const;

export function SketchPad({ onAdd, onClose, title = "Sketch a picture", action = "Add sketch to chapter", note = "Draw with a mouse, pen, or touch. Your sketch becomes a picture you can crop and letter in the Workshop." }:
  { onAdd: (file: File) => Promise<boolean>; onClose: () => void; title?: string; action?: string; note?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), strokes = useRef<Stroke[]>([]);
  const active = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const adding = useRef(false), addTouch = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [ink, setInk] = useState<string>(INKS[0][1]), [size, setSize] = useState<string>("10");
  const [count, setCount] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState("");

  function paint() {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const draft = active.current?.stroke;
    for (const stroke of draft ? [...strokes.current, draft] : strokes.current) {
      const outline = getStroke(stroke.points, { size: stroke.size, simulatePressure: !stroke.pressure, last: stroke !== draft });
      if (!outline.length) continue;
      ctx.fillStyle = stroke.color;
      ctx.beginPath();
      outline.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
      ctx.fill();
    }
  }
  function point(e: PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - rect.left) * WIDTH / rect.width, (e.clientY - rect.top) * HEIGHT / rect.height, e.pressure || .5];
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (busy || active.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    active.current = { pointer: e.pointerId, stroke: { points: [point(e)], color: ink, size: Number(size), pressure: e.pointerType === "pen" } };
    paint();
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.pointer !== e.pointerId) return;
    active.current.stroke.points.push(point(e));
    paint();
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, keep: boolean) {
    if (active.current?.pointer !== e.pointerId) return;
    if (keep) strokes.current.push(active.current.stroke);
    active.current = null;
    setCount(strokes.current.length);
    paint();
  }
  function undo() {
    if (busy || active.current) return;
    strokes.current.pop();
    setCount(strokes.current.length);
    paint();
  }
  async function add() {
    if (!canvas.current || !count || adding.current || active.current) return;
    adding.current = true;
    setBusy(true); setError("");
    try {
      const png = await new Promise<Blob | null>(resolve => canvas.current!.toBlob(resolve, "image/png"));
      if (!png || !await onAdd(new File([png], "Hand-drawn sketch.png", { type: "image/png" }))) {
        setError("The sketch could not be added. Your drawing is still here.");
      }
    } catch { setError("The sketch could not be added. Your drawing is still here."); }
    finally { adding.current = false; setBusy(false); }
  }
  function endAddTouch(e: PointerEvent<HTMLButtonElement>) {
    const tap = addTouch.current;
    addTouch.current = null;
    if (tap && tap.pointer === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= 8) void add();
  }

  return <Modal title={title} onClose={() => { if (!busy) onClose(); }} wide>
    <div className="sketch-pad">
      <canvas ref={canvas} className="sketch-paper" aria-label="Drawing area" width={WIDTH} height={HEIGHT}
        onPointerDown={start} onPointerMove={move} onPointerUp={e => finish(e, true)} onPointerCancel={e => finish(e, false)} onLostPointerCapture={e => finish(e, false)} />
      <div className="stack sketch-controls">
        <p className="c2">{note}</p>
        <fieldset disabled={busy} className="scene-rhythm"><legend>Ink</legend><div className="bar wrap">
          {INKS.map(([name, color]) => <button key={name} className="btn sketch-ink" aria-pressed={ink === color} onClick={() => setInk(color)}>
            <span aria-hidden="true" style={{ backgroundColor: color }} />{name}</button>)}
        </div></fieldset>
        <fieldset disabled={busy} className="scene-rhythm"><legend>Stroke size</legend>
          <Seg label="Stroke size" options={SIZES} value={size} onChange={setSize} /></fieldset>
        <button className="btn" disabled={!count || busy} onClick={undo}><Icon name="arrow-back-up" />Undo stroke</button>
        {error && <p className="bad-text" role="alert">{error}</p>}
        <button className="btn p" disabled={!count || busy} onClick={() => void add()}
          onPointerDown={e => { if (e.pointerType === "touch" && e.isPrimary) addTouch.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY }; }}
          onPointerCancel={() => { addTouch.current = null; }} onPointerUp={endAddTouch}>
          {busy ? "Adding…" : action}
        </button>
      </div>
    </div>
  </Modal>;
}
