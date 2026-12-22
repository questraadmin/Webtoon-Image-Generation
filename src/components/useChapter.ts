"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Strip } from "../domain/strip.ts";
import type { ChapterDoc } from "../domain/types.ts";
import { api, ApiError } from "./client.ts";

export type SaveState = "saved" | "saving" | "unsaved" | "error" | "conflict";
export type ChapterControl = {
  id: string | null; doc: Strip | null; save: SaveState; error: string; canUndo: boolean; canRedo: boolean;
  /** Edits that share a tag (one drag, one burst of typing) undo as one step. */
  commit: (change: (s: Strip) => Strip, tag?: string) => void;
  undo: () => void; redo: () => void; flush: () => Promise<boolean>; reload: () => Promise<void>;
};

/** One open chapter: undo history, autosave, and a refusal to overwrite a newer copy. */
export function useChapter(projectId: string, chapterId: string | null): ChapterControl {
  const [doc, setDoc] = useState<Strip | null>(null), [save, setSave] = useState<SaveState>("saved"), [error, setError] = useState("");
  const [loaded, setLoaded] = useState("");
  const [history, setHistory] = useState({ undo: 0, redo: 0 });
  const live = useRef({ doc: null as Strip | null, rev: 0, past: [] as Strip[], future: [] as Strip[], tag: "", at: 0, dirty: false, stuck: false, saving: null as Promise<boolean> | null, timer: 0, id: "" });

  const flush = useCallback(async (): Promise<boolean> => {
    const s = live.current;
    clearTimeout(s.timer);
    if (s.saving) await s.saving;
    if (!s.dirty || !s.doc) return !s.stuck;
    if (s.stuck) return false;
    const { doc: sending, id } = s;
    s.dirty = false;
    setSave("saving");
    s.saving = (async () => {
      try {
        const { rev } = await api<{ rev: number }>("PUT", `/projects/${projectId}/chapters/${id}`, { rev: s.rev, doc: sending });
        if (s.id !== id) return true;
        s.rev = rev; setSave(s.dirty ? "unsaved" : "saved"); setError("");
        return true;
      } catch (e) {
        if (s.id !== id) return false;
        s.dirty = true; setError((e as Error).message);
        if (e instanceof ApiError && e.status === 409) { s.stuck = true; setSave("conflict"); }
        else { setSave("error"); s.timer = window.setTimeout(() => void flushRef.current(), 4000); }
        return false;
      } finally { s.saving = null; }
    })();
    const ok = await s.saving;
    return ok && s.dirty ? flushRef.current() : ok;
  }, [projectId]);
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const show = useCallback((next: Strip) => {
    const s = live.current;
    s.doc = next; s.dirty = true; setDoc(next); setHistory({ undo: s.past.length, redo: s.future.length });
    if (s.stuck) return;
    setSave("unsaved"); clearTimeout(s.timer); s.timer = window.setTimeout(() => void flushRef.current(), 600);
  }, []);
  const commit = useCallback((change: (s: Strip) => Strip, tag = "") => {
    const s = live.current;
    if (!s.doc) return;
    const next = change(s.doc);
    if (next === s.doc) return;
    if (!tag || tag !== s.tag || (!tag.startsWith("drag") && Date.now() - s.at > 1500)) { s.past.push(s.doc); if (s.past.length > 200) s.past.shift(); }
    s.tag = tag; s.at = Date.now(); s.future = []; show(next);
  }, [show]);
  const step = useCallback((from: "past" | "future") => {
    const s = live.current, next = s[from].pop();
    if (!next || !s.doc) return;
    s[from === "past" ? "future" : "past"].push(s.doc); s.tag = ""; show(next);
  }, [show]);
  const undo = useCallback(() => step("past"), [step]), redo = useCallback(() => step("future"), [step]);

  const load = useCallback(async () => {
    if (!chapterId) return;
    const s = live.current;
    clearTimeout(s.timer);
    try {
      const c = await api<ChapterDoc>("GET", `/projects/${projectId}/chapters/${chapterId}`);
      Object.assign(s, { doc: c.doc, rev: c.rev, past: [], future: [], dirty: false, stuck: false, id: c.id, tag: "" });
      setDoc(c.doc); setLoaded(c.id); setSave("saved"); setError(""); setHistory({ undo: 0, redo: 0 });
    } catch (e) { setError((e as Error).message); setSave("error"); }
  }, [projectId, chapterId]);
  useEffect(() => { const t = setTimeout(() => void load()); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => { if (live.current.dirty || live.current.saving) { void flushRef.current(); e.preventDefault(); } };
    addEventListener("beforeunload", leaving);
    return () => { removeEventListener("beforeunload", leaving); void flushRef.current(); };
  }, []);
  return { id: chapterId, doc: loaded === chapterId ? doc : null, save, error, canUndo: history.undo > 0, canRedo: history.redo > 0, commit, undo, redo, flush, reload: load };
}
