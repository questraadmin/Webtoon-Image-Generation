"use client";
import { createContext, useContext } from "react";
import type { Asset, Card, CardKind, ContextItem, Job, Snapshot, Take, View } from "../domain/types.ts";
import type { ChapterControl } from "./useChapter.ts";
import type { Toast } from "./ui.tsx";

export type Selection = { type: "sequence" | "panel" | "letter"; id: string } | null;
export type Region = { x: number; y: number; w: number; h: number };
export type Drawing = { jobs: Job[]; takes: Take[] };
export type Studio = Snapshot & {
  chapter: ChapterControl; drawing: Drawing; refreshDrawing: () => Promise<void>; refresh: () => Promise<void>;
  /** Run a change, reload the project, and report a problem in plain words. */
  act: <T>(work: () => Promise<T>) => Promise<T | undefined>;
  toast: (text: string, more?: Omit<Toast, "text">) => void;
  view: View; go: (v: View) => void; openChapter: (id: string) => Promise<void>;
  selection: Selection; select: (s: Selection) => void;
  region: Region | null; setRegion: (r: Region | null) => void;
  cardId: string | null; selectCard: (id: string | null) => void;
  editCard: (card: Card | { kind: CardKind; title?: string; body?: string; source?: "partner"; onSaved?: () => void }) => void;
  extra: ContextItem[]; setExtra: (c: ContextItem[]) => void; path: string;
  /** Open the builder for someone or something in the cast. */
  build: (cardId: string) => void; share: () => void;
  addArtwork: (files: File[]) => Promise<Asset[]>;
};
export const StudioContext = createContext<Studio | null>(null);
export const useStudio = () => useContext(StudioContext)!;
export const KIND: Record<CardKind, { name: string; many: string; hint: string; icon: string }> = {
  premise: { name: "Premise", many: "Premise", hint: "The core idea in a sentence or two", icon: "book-2" },
  character: { name: "Character", many: "Characters", hint: "Who they are, what they want, how they change", icon: "users" },
  scene: { name: "Scene", many: "Scenes", hint: "What happens, line by line. Put dialogue in quotes", icon: "layout-list" },
  place: { name: "Place", many: "Places", hint: "Somewhere the story keeps coming back to", icon: "map-pin" },
  creature: { name: "Creature", many: "Creatures", hint: "Pets, wild things, monsters", icon: "paw" },
  object: { name: "Object", many: "Objects", hint: "Anything that has to look the same every time", icon: "key" },
  world: { name: "World", many: "World and lore", hint: "Rules, factions and history", icon: "map-2" },
  arc: { name: "Arc", many: "Arcs and chapters", hint: "Where the story is heading", icon: "arrow-right" },
  style: { name: "Art direction", many: "Art direction", hint: "Line, colour, light and mood", icon: "photo" },
  note: { name: "Note", many: "Notes", hint: "Loose thoughts", icon: "pencil" },
};
