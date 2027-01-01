"use client";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/** Phones, upright or on their side. The same rule as the phone styles in globals.css. */
const PHONE = "(max-width:820px),(max-height:500px) and (pointer:coarse)";
export const usePhone = () => useSyncExternalStore(tell => { const m = matchMedia(PHONE); m.addEventListener("change", tell); return () => m.removeEventListener("change", tell); }, () => matchMedia(PHONE).matches, () => false);

/** Icons come from a font, so no vector files are used anywhere. */
export const Icon = ({ name, size = 16 }: { name: string; size?: number }) => <i aria-hidden="true" className={`ti ti-${name}`} style={{ fontSize: size }} />;

export function Modal({ title, children, onClose, wide, full }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; /** Fills the screen and brings its own heading and footer. */ full?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); if (d.classList.contains("full")) d.focus(); return () => d.close(); }, []);
  return <dialog ref={ref} tabIndex={-1} aria-labelledby={id} className={"g3 modal" + (wide ? " wide" : full ? " full" : "")} onCancel={e => { e.preventDefault(); onClose(); }}
    onPointerDown={e => { if (e.target === ref.current) onClose(); }} onKeyDown={e => e.stopPropagation()}>
    <div className="modal-in">{full ? <h2 id={id} className="sr">{title}</h2> : <header><h2 id={id} className="t16 w6">{title}</h2>
      <button className="btn q ic" aria-label="Close" onClick={onClose}><Icon name="x" /></button></header>}{children}</div>
  </dialog>;
}

export type MenuItem = { label: string; icon?: string; danger?: boolean; disabled?: boolean; run: () => void };
export function Menu({ label, icon = "dots", items, text, className = "btn q ic sm", up }: { label: string; icon?: string; items: MenuItem[]; text?: string; className?: string; up?: boolean }) {
  const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [open]);
  return <div ref={root} className="menu-root" onKeyDown={e => {
    if (!open) return;
    const all = [...root.current!.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)")], i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { setOpen(false); root.current?.querySelector("button")?.focus(); }
    else if (e.key === "ArrowDown") all[(i + 1) % all.length]?.focus();
    else if (e.key === "ArrowUp") all[(i - 1 + all.length) % all.length]?.focus();
    else return;
    e.preventDefault(); e.stopPropagation();
  }}>
    <button type="button" className={className} aria-label={text ? undefined : label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={icon} />{text}</button>
    {open && <div className={"menu g2 pop" + (up ? " up" : "")} role="menu" aria-label={label}>{items.map(item =>
      <button type="button" key={item.label} role="menuitem" className={"mi" + (item.danger ? " danger" : "")} disabled={item.disabled}
        onClick={() => { setOpen(false); item.run(); }}>{item.icon && <Icon name={item.icon} />}{item.label}</button>)}</div>}
  </div>;
}

export type Toast = { text: string; bad?: boolean; undo?: () => void };
export function useToast() {
  const [toast, set] = useState<(Toast & { key: number }) | null>(null);
  const show = useCallback((text: string, more: Omit<Toast, "text"> = {}) => set({ text, ...more, key: Date.now() }), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => set(null), toast.undo || toast.bad ? 9000 : 4000); return () => clearTimeout(t); }, [toast]);
  const node = <div className="toast-area" role={toast?.bad ? "alert" : "status"}>{toast && <div key={toast.key} className={"g2 toast pop" + (toast.bad ? " bad" : "")}>
    <span>{toast.text}</span>{toast.undo && <button className="btn sm" onClick={() => { toast.undo!(); set(null); }}>Undo</button>}
    <button className="btn q ic sm" aria-label="Dismiss" onClick={() => set(null)}><Icon name="x" size={14} /></button></div>}</div>;
  return { show, node };
}

export const pickFiles = (many: boolean) => new Promise<File[]>(done => {
  const input = document.createElement("input");
  Object.assign(input, { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: many });
  input.onchange = () => done([...input.files ?? []]);
  input.oncancel = () => done([]);
  input.click();
});
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: (readonly [T, string])[]; onChange: (v: T) => void }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, name]) =>
    <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>)}</div>;
}
/** Text fields that save when you leave them, and never lose focus mid-word. */
export function Commit({ value, onSave, onDone, label, className = "inp", ...rest }: { value: string; onSave: (v: string) => void; onDone?: () => void; label: string; className?: string; maxLength?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input {...rest} autoFocus={!!onDone} aria-label={label} className={className} value={draft ?? value} onChange={e => setDraft(e.target.value)}
    onBlur={() => { if (draft !== null && draft.trim() && draft !== value) onSave(draft.trim()); setDraft(null); onDone?.(); }}
    onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(null); onDone?.(); } e.stopPropagation(); }} />;
}
export function Num({ label, value, onChange, min = -9999, max = 9999, step = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <label className="num"><span>{label}</span><input type="number" className="inp" min={min} max={max} step={step} value={draft ?? Math.round(value * 100) / 100}
    onChange={e => { setDraft(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) onChange(n); }} onBlur={() => setDraft(null)} /></label>;
}
/** Settled or not, in words and shape. White fill is kept for the main action on screen. */
export const Status = ({ canon }: { canon: boolean }) => <span className={"tag " + (canon ? "canon" : "dash")}>{canon && <Icon name="check" size={11} />}{canon ? "Canon" : "Idea"}</span>;
