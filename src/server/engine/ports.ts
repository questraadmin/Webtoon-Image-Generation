import type { Advice, Direction, Note, Review } from "../../domain/direction.ts";
import type { Category, LibraryEntry } from "../../domain/library.ts";
import type { LookChoice } from "../../domain/looks.ts";
import type { Panel, Strip } from "../../domain/strip.ts";
import type { DrawRequest, EnginePart } from "../../domain/types.ts";

// Every replaceable part of the studio's intelligence, one interface each.
// Two parts already had their own homes and keep them:
//   Creative Partner          ../partner.ts          (Partner)
//   Image generation          ../providers/types.ts  (ImageProvider)

/** A story card with its character sheet, as the drawing side sees it. */
export type Fact = { id: string; kind: string; title: string; body: string; status: "idea" | "canon"; values: Record<string, string> };

/** Story state and character memory: what is true in this story, and which of it matters here. */
export interface StoryMemory { info: EnginePart; recall(projectId: string, about: { text: string; sceneId?: string | null }): Fact[] }

/** The Intelligent Visual Director. Suggests staging and pacing, never applies them. */
export interface VisualDirector {
  info: EnginePart;
  advise(input: { brief: string; panel: Panel; before: Panel | null; /** The scene so far, nearest first. */ earlier: string[]; facts: Fact[]; look: LookChoice; find: ReferenceRetriever["find"] }): Promise<Advice>;
  reviewChapter(input: { strip: Strip }): Promise<Note[]>;
}
export interface ReferenceRetriever { info: EnginePart; find(input: { text: string; prefer: Category[]; limit: number }): Promise<{ entry: LibraryEntry; why: string }[]> }
export type StyleReading = { lookId: string; palette: string[]; summary: string };
/** Turns a moodboard into a direction the creator can accept or ignore. */
export interface StyleReader { info: EnginePart; read(input: { pictures: Buffer[]; notes: string[]; story: string }): Promise<StyleReading> }
/** Looks a finished take over before the creator does. Advice only: it never rejects anything itself. */
export interface ArtCritic { info: EnginePart; review(input: { request: DrawRequest; direction: Direction | null; recipe: string | null; words: number }): Promise<Review | null> }

export type Engine = { memory: StoryMemory; director: VisualDirector; retriever: ReferenceRetriever; style: StyleReader; critic: ArtCritic };
