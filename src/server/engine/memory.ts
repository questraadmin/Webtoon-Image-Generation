import { settingFrom } from "../../domain/cast.ts";
import { cards, links } from "../store.ts";
import type { Fact, StoryMemory } from "./ports.ts";

const says = (text: string, title: string) => title.split(/\s+/).filter(w => w.length > 2 && !/^(the|and|old|inspector|captain|mrs?)$/i.test(w)).some(w => text.toLowerCase().includes(w.toLowerCase()));
/** Reads the project's own cards. Not simulated: this is the story as the creator left it. */
export const projectMemory: StoryMemory = {
  info: { id: "project-memory", name: "Story memory", simulated: false, does: "Remembers your cast, places and canon" },
  recall(projectId, { text, sceneId }) {
    const all = cards(projectId).filter(c => ["character", "creature", "place", "object"].includes(c.kind)), near = new Set(links(projectId).flatMap(l => l.fromId === sceneId ? [l.toId] : l.toId === sceneId ? [l.fromId] : []));
    const setting = settingFrom(text), rank = (c: typeof all[number]) => (says(text, c.title) ? 8 : 0) + (near.has(c.id) ? 4 : 0) + (c.profile.values.part === "lead" ? 3 : 0) + (c.kind === "place" && setting && c.profile.values.setting === setting ? 5 : 0) + (c.status === "canon" ? 1 : 0);
    return all.map(c => ({ c, n: rank(c) })).sort((a, b) => b.n - a.n || a.c.sort - b.c.sort).map(({ c }): Fact => ({ id: c.id, kind: c.kind, title: c.title, body: c.body, status: c.status, values: c.profile.values }));
  },
};
