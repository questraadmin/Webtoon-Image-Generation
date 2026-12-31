import type { Profile } from "./cast.ts";
import type { Direction, Review } from "./direction.ts";
import type { LookChoice } from "./looks.ts";
import type { Strip } from "./strip.ts";

export type ProjectStatus = "active" | "archived" | "trashed";
export const VIEWS = ["map", "cast", "refs", "workshop", "read"] as const;
export type View = typeof VIEWS[number];
/** What readers see on the front of the series. */
export type Series = { logline: string; genre: string; audience: string; coverAssetId: string | null };
export const noSeries: Series = { logline: "", genre: "", audience: "", coverAssetId: null };
export type Project = {
  id: string; title: string; status: ProjectStatus; createdAt: number; updatedAt: number;
  view: View; chapterId: string | null; partnerId: string;
  /** Outside services the creator lets read this project. */
  allowed: string[];
  series: Series; look: LookChoice;
};
export const CARD_KINDS = ["premise", "character", "place", "creature", "object", "world", "arc", "scene", "style", "note"] as const;
export type CardKind = typeof CARD_KINDS[number];
export type CardStatus = "idea" | "canon";
export type Card = {
  id: string; projectId: string; kind: CardKind; title: string; body: string; status: CardStatus;
  sort: number; rev: number; needsReview: boolean; source: "you" | "partner"; updatedAt: number;
  /** True when the main character doesn't know this yet. */
  secret: boolean;
  /** The choices that keep a character, creature, place or object looking the same. */
  profile: Profile;
};
export type CardVersion = { rev: number; title: string; body: string; status: CardStatus; at: number };
/** A named connection. Scenes link to the characters and places that appear in them. */
export type Link = { id: string; fromId: string; toId: string; label: string };
export type Asset = {
  id: string; projectId: string; name: string; mime: string; width: number; height: number; bytes: number;
  source: "import" | "generated" | "simulated" | "library"; mayShare: boolean; createdAt: number;
};
export const REF_ROLES = ["sheet", "portrait", "expression", "outfit", "environment", "art style", "other"] as const;
export type RefRole = typeof REF_ROLES[number];
export type Reference = {
  id: string; cardId: string | null; assetId: string; role: RefRole; label: string;
  status: "idea" | "approved" | "replaced"; replacesId: string | null; createdAt: number;
  /** Which picture of a character sheet this is, such as "front" or "happy". */
  slot: string;
  /** What the creator likes about it. */
  note: string;
};
export type Chapter = { id: string; projectId: string; title: string; sort: number; rev: number; updatedAt: number };
export type ChapterDoc = Chapter & { doc: Strip };
export type ChapterVersion = { id: string; label: string; at: number; auto: boolean };
/** A private, simulated publication: a frozen copy of the chapter. Nothing leaves this computer. */
export type Release = { id: string; chapterId: string; title: string; note: string; at: number; endedAt: number | null; chapterRev: number };
export type ContextItem = { type: "card" | "chapter" | "sequence" | "panel" | "region" | "letter" | "reference"; id: string; label: string; detail?: string };
export type Proposal = {
  id: string; state: "open" | "accepted" | "dismissed";
} & ({ type: "card"; kind: CardKind; title: string; body: string; profile?: Profile; cardId?: string }
  /** A change to a card that exists. Nothing moves until the creator applies it. */
  | { type: "revise"; cardId: string; title: string; body: string }
  | { type: "sequence"; title: string; sceneId: string | null; beats: import("./plan.ts").Beat[] });
export type Message = { id: string; role: "you" | "partner"; text: string; context: ContextItem[]; proposals: Proposal[]; at: number; meta?: MessageMeta };
/** An answer the creator can pick instead of typing. */
export type Choice = { id: string; label: string; detail: string; card?: { kind: CardKind; title: string; body: string; values?: Record<string, string> }; look?: string; layout?: string; go?: View };
export type MessageMeta = { choices?: Choice[]; picked?: string; ask?: string; via?: { name: string; cost: number | null; ms: number }; problem?: { code: string; held: boolean }; notes?: string[] };

export type DrawMethod = "direct" | "rough" | "refine" | "region";
export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "unknown";
export type CostState = "none" | "reserved" | "settled" | "released" | "unconfirmed";
export type DrawRequest = {
  method: DrawMethod; brief: string; count: number; referenceIds: string[]; cardIds: string[];
  region: { x: number; y: number; w: number; h: number } | null; parentTakeId: string | null; width: number; height: number;
  /** How to stage it, if that has been decided. */
  direction: Direction | null;
  /** What to change, in the creator's words, when revising. */
  note: string;
  /** Set when this is a character sheet picture instead of a picture in a chapter. */
  sheet: { cardId: string; slot: string } | null;
};
export type Job = {
  id: string; projectId: string; chapterId: string; panelId: string; provider: string; model: string; status: JobStatus;
  request: DrawRequest; error: string | null; errorCode: string | null; costState: CostState;
  reserved: number; settled: number | null; createdAt: number; startedAt: number | null; endedAt: number | null;
};
export type TakeStatus = "new" | "accepted" | "rejected";
export type Take = {
  id: string; panelId: string; jobId: string | null; assetId: string | null; tone: number;
  source: "import" | "placeholder" | "generated" | "simulated"; rough: boolean; status: TakeStatus; createdAt: number;
  review: Review | null; direction: Direction | null; note: string;
};
export type ProviderInfo = {
  id: string; name: string; model: string; paid: boolean; placeholder: boolean;
  /** True when the pictures are prepared or computed here, not made by an AI model. */
  simulated?: boolean; methods: DrawMethod[]; maxCount: number;
};
export type PartnerInfo = { id: string; name: string; offline: boolean; simulated?: boolean };
/** One replaceable part of the studio, and whether it is simulated today. */
export type EnginePart = { id: string; name: string; simulated: boolean; does: string };
export type PartnerChoice = PartnerInfo & { company: string; model: string; paid: boolean; terms: string; blocked: string | null };
export type AiCall = { id: string; projectId: string | null; purpose: "chat" | "compare"; provider: string; model: string; effort: string; status: "running" | "succeeded" | "failed" | "cancelled" | "unknown"; error: string | null; errorCode: string | null;
  costState: CostState; reserved: number; settled: number | null; inputTokens: number | null; cachedTokens: number | null; cacheWriteTokens: number | null; outputTokens: number | null; reasoningTokens: number | null;
  trace: { cards: { id: string; rev: number }[]; instructions: string; task: string }; createdAt: number; endedAt: number | null };
export const SCORES = [{ id: "creative", name: "Creative quality" }, { id: "canon", name: "Fits canon and context" }, { id: "visual", name: "Useful for drawing" }, { id: "pacing", name: "Clear sequence and pacing" }, { id: "agency", name: "Did what I asked, left choices to me" }] as const;
export type CompareCase = { id: string; title: string; task: string; message: string; cards: { kind: CardKind; title: string; body: string; status: CardStatus; secret: boolean }[]; notes: string; createdAt: number };
export type CompareRun = { id: string; batchId: string; caseId: string; provider: string | null; model: string | null; label: string; instructionSet: string; instructionHash: string; status: "queued" | "running" | "done" | "failed" | "cancelled";
  reply: { text: string; proposals: Proposal[]; problems: string[] } | null; valid: boolean | null; ms: number | null; error: string | null; scores: Record<string, number | null> | null; accepted: boolean | null; notes: string | null; ratedAt: number | null; createdAt: number;
  cost: number | null; costState: CostState | null; inputTokens: number | null; outputTokens: number | null; reasoningTokens: number | null; cachedTokens: number | null; shown: boolean; blind?: boolean };
export type CompareSummary = { provider: string; model: string; set: string; hash: string; answers: number; finished: number; valid: number; rated: number; accepted: number; scores: Record<string, number | null>; ms: number | null; cost: number; costUnknown: boolean; perAccepted: number | null; outputTokens: number | null; reasoningTokens: number | null };
export type Cover = { line: string; bands: { y: number; h: number; color: string }[]; panels: { x: number; y: number; w: number; h: number; tone: number; assetId: string | null }[] };
export type Snapshot = {
  project: Project; cards: Card[]; links: Link[]; assets: Asset[]; references: Reference[]; chapters: Chapter[];
  messages: Message[]; provider: ProviderInfo; partner: PartnerInfo; partners: PartnerChoice[]; answering: boolean;
  releases: Release[]; engine: EnginePart[];
};
