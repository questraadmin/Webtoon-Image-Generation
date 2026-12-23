"use client";
import { useMemo, useState } from "react";
import { beatsToSequence, planBeats, shortTitle } from "../domain/plan.ts";
import type { Sequence } from "../domain/strip.ts";
import { StripView } from "./StripView.tsx";
import { Modal, Seg } from "./ui.tsx";

const RHYTHMS = [["natural", "As written"], ["quick", "Quick cuts"], ["reveal", "Slow reveal"]] as const;
type Rhythm = typeof RHYTHMS[number][0];
const MAX_SENTENCES = 40;

export function SceneDraft({ onAdd, onClose }: { onAdd: (text: string, scene: Sequence) => Promise<boolean>; onClose: () => void }) {
  const [text, setText] = useState(""), [rhythm, setRhythm] = useState<Rhythm>("natural"), [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const beats = useMemo(() => planBeats(text, Infinity), [text]);
  const overflow = beats.length > MAX_SENTENCES;
  const title = shortTitle(text) || "Untitled scene";
  const sequence = useMemo(() => {
    const scene = beatsToSequence(beats.slice(0, MAX_SENTENCES), title, null);
    scene.panels.forEach((panel, i) => {
      if (!i) return;
      if (rhythm === "quick") panel.gap = 36;
      if (rhythm === "reveal" && i === scene.panels.length - 1) panel.gap = 380;
    });
    return scene;
  }, [beats, title, rhythm]);
  const ready = sequence.panels.length > 0 && !overflow;
  async function add() {
    if (!ready || busy) return;
    setBusy(true); setError("");
    try {
      if (!await onAdd(text, sequence)) setError("The scene could not be added. Your draft is still here.");
    } catch { setError("The scene could not be added. Your draft is still here."); }
    finally { setBusy(false); }
  }

  return <Modal title="Write a scene" onClose={() => { if (!busy) onClose(); }} wide>
    <div className="scene-draft">
      <div className="stack">
        <label className="field">Your scene
          <textarea autoFocus className="inp scene-writing" maxLength={2000} rows={8} value={text} disabled={busy}
            placeholder={'A bicycle rolls past an open gate.\n“I thought you’d left.”\nA light comes on upstairs.'}
            onChange={e => setText(e.target.value)} />
        </label>
        <p className="c2 t12">Give each moment its own line. Put spoken words in quotes.</p>
        <fieldset disabled={busy} className="scene-rhythm">
          <legend>Scroll rhythm</legend>
          <Seg label="Scroll rhythm" options={RHYTHMS} value={rhythm} onChange={setRhythm} />
        </fieldset>
        {overflow && <p role="alert" className="bad-text">Keep this scene to 40 moments. You can draft the next scene separately.</p>}
        {error && <p role="alert" className="bad-text">{error}</p>}
        <button className="btn p scene-add" disabled={!ready || busy} onClick={() => void add()}>{busy ? "Adding…" : "Add to chapter"}</button>
      </div>
      <section className="scene-preview" aria-label="Scroll preview">
        <h3 className="t13 w6">Scroll preview</h3>
        <div className="scene-preview-scroll thin" tabIndex={0} aria-label="Preview panels">
          {sequence.panels.length > 0 ? <StripView strip={{ v: 1, sequences: [sequence] }} assets={[]} scale={.22} notes />
            : <p className="c2 t12">Your panels appear here as you write.</p>}
        </div>
      </section>
    </div>
  </Modal>;
}
