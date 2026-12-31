"use client";
import { useMemo, useRef, useState } from "react";
import { layoutStrip, letterOrigin, sliceStrip, STRIP_WIDTH } from "../domain/strip.ts";
import { zip } from "../domain/zip.ts";
import { assetUrl, saveFile } from "./client.ts";
import { letterBounds, loadFonts, paintLetters, paintSequence } from "./paint.ts";
import { useStudio } from "./studio.ts";
import { Icon, Modal, Seg } from "./ui.tsx";

const load = (id: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("A picture could not be read, so nothing was exported.")); i.src = assetUrl(id); });

export function ExportDialog({ sequenceId, onClose }: { sequenceId: string | null; onClose: () => void }) {
  const s = useStudio(), full = s.chapter.doc!, [scope, setScope] = useState<"chapter" | "sequence">("chapter"), [type, setType] = useState<"png" | "jpeg">("png");
  const [width, setWidth] = useState("800"), [slice, setSlice] = useState("1280"), [status, setStatus] = useState(""), [error, setError] = useState(""), stop = useRef(false);
  const strip = useMemo(() => scope === "sequence" ? { ...full, sequences: full.sequences.filter(q => q.id === sequenceId) } : full, [scope, full, sequenceId]);
  const panels = strip.sequences.flatMap(q => q.panels), grey = panels.filter(p => !p.assetId).length, unapproved = panels.filter(p => p.assetId && !p.approved).length;
  const k = Number(width) / STRIP_WIDTH, layout = layoutStrip(strip), busy = strip.sequences.flatMap(q => { const at = layout.sequences[q.id];
    return [...Object.values(at.panels).map(b => ({ y: at.y + b.y, h: b.h })), ...q.letters.map(l => { const o = letterOrigin(l, at.panels), b = letterBounds(l); return { y: at.y + o.y + b.top, h: b.h }; })]; });
  const slices = sliceStrip(Math.ceil(layout.height), Math.floor(Number(slice) / k), busy), cut = slices.filter(x => !x.clean).length;

  async function run() {
    setError(""); stop.current = false;
    try {
      await loadFonts();
      const ids = [...new Set(panels.flatMap(p => [p.assetId, p.breakout?.backId, p.breakout?.frontId].filter(x => !!x) as string[]))], images = new Map<string, HTMLImageElement>();
      for (const [i, id] of ids.entries()) { setStatus(`Reading pictures, ${i + 1} of ${ids.length}`); images.set(id, await load(id)); }
      const files: { name: string; bytes: Uint8Array<ArrayBuffer> }[] = [], canvas = document.createElement("canvas");
      for (const [i, part] of slices.entries()) {
        if (stop.current) { setStatus(""); return; }
        setStatus(`Making image ${i + 1} of ${slices.length}`);
        canvas.width = Number(width); canvas.height = Math.max(1, Math.round((part.y + part.h) * k) - Math.round(part.y * k));
        const ctx = canvas.getContext("2d")!; ctx.imageSmoothingQuality = "high"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.translate(0, -Math.round(part.y * k)); ctx.scale(k, k);
        const near = strip.sequences.filter(q => { const a = layout.sequences[q.id]; return a.y < part.y + part.h && a.y + a.h > part.y; });
        for (const q of near) paintSequence(ctx, q, layout.sequences[q.id], STRIP_WIDTH, images);
        // Bubbles can hang past the edge of their sequence, so all lettering goes on last.
        for (const q of strip.sequences) paintLetters(ctx, q, layout.sequences[q.id]);
        const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/" + type, .92));
        if (!blob) throw new Error("This size is too large for the browser. Choose shorter images.");
        files.push({ name: `${String(i + 1).padStart(3, "0")}.${type === "png" ? "png" : "jpg"}`, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      const chapter = s.chapters.find(c => c.id === s.chapter.id)?.title ?? "Chapter", title = scope === "chapter" ? chapter : strip.sequences[0].title;
      files.push({ name: "contents.json", bytes: new TextEncoder().encode(JSON.stringify({ project: s.project.title, chapter, part: scope === "chapter" ? null : title, exported: new Date().toISOString(), width: Number(width), placeholders: grey, simulated: panels.filter(p => s.assets.find(a => a.id === p.assetId)?.source === "simulated").length, unapproved,
        images: slices.map((x, i) => ({ file: files[i].name, top: Math.round(x.y * k), height: Math.round((x.y + x.h) * k) - Math.round(x.y * k) })) }, null, 2)) });
      await saveFile(zip(files), `${`${s.project.title} ${title}`.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 100) || "export"}.zip`);
      setStatus(`Exported ${slices.length} ${slices.length === 1 ? "image" : "images"}. Your project is unchanged.`);
    } catch (e) { setStatus(""); setError((e as Error).message); }
  }
  const working = status.startsWith("Making") || status.startsWith("Reading");
  return <Modal title="Export" onClose={() => { stop.current = true; onClose(); }}><div className="stack">
    {sequenceId && <Seg label="Export" value={scope} onChange={setScope} options={[["chapter", "Whole chapter"], ["sequence", "This sequence"]]} />}
    <div className="grid2"><label className="field">Width<select className="inp" value={width} onChange={e => setWidth(e.target.value)}><option value="800">800 px</option><option value="1080">1080 px</option><option value="1600">1600 px</option></select></label>
      <label className="field">Longest image<select className="inp" value={slice} onChange={e => setSlice(e.target.value)}><option value="1280">1280 px</option><option value="2400">2400 px</option><option value="5000">5000 px</option><option value="10000">10,000 px</option></select></label>
      <label className="field">Format<select className="inp" value={type} onChange={e => setType(e.target.value as "png")}><option value="png">PNG, best quality</option><option value="jpeg">JPEG, smaller files</option></select></label></div>
    <p>{panels.length ? `${slices.length} ${slices.length === 1 ? "image" : "images"} in one ZIP file, numbered in reading order.` : "There are no pictures to export yet."}</p>
    {cut > 0 && <p className="c2">{cut} {cut === 1 ? "cut goes" : "cuts go"} through a picture because it’s taller than one image. They join up exactly.</p>}
    {grey > 0 && <p className="notice">{grey} {grey === 1 ? "picture is still a grey block" : "pictures are still grey blocks"} and will export that way.</p>}
    {unapproved > 0 && <p className="c2">{unapproved} {unapproved === 1 ? "picture isn’t" : "pictures aren’t"} approved yet.</p>}
    {error && <p role="alert" className="bad-text">{error}</p>}<p role="status" className="c2">{status}</p>
    <div className="bar end"><button className="btn p" disabled={!panels.length || working} onClick={() => void run()}><Icon name="download" />{working ? "Exporting…" : "Export"}</button></div></div></Modal>;
}
