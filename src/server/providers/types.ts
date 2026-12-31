import type { LookChoice } from "../../domain/looks.ts";
import type { DrawRequest, ProviderInfo } from "../../domain/types.ts";

export type Drawn = {
  /** Encoded picture, or null for a grey placeholder block. */
  image: Buffer | null;
  tone: number;
  /** The provider’s own record of how it was made. Stored, handed back when revising, never read by the app. */
  recipe?: string;
};
export type DrawInput = DrawRequest & {
  /** Reference pictures the creator has allowed to leave this computer. */
  references: { id: string; mime: string; bytes: () => Promise<Buffer> }[];
  /** The picture being refined, for "refine" and "region". */
  parent: { mime: string; bytes: () => Promise<Buffer>; recipe: string | null } | null;
  /** Approved story facts the creator chose to include. */
  facts: { id: string; kind: string; title: string; body: string; values: Record<string, string> }[];
  look: LookChoice;
  /** What the pictures before this one in the scene show, nearest first. Only for artists that run on this computer. */
  earlier: string[];
  /** How many bubbles and captions sit on it, so that room can be left for them. */
  words: number;
  /** Different for every request, the same if one is looked at again. */
  nonce: string;
};
export type DrawResult = { drawn: Drawn[]; cost: number | null; model?: string };

/**
 * One image service. To connect a real one, implement this and register it in
 * ./index.ts. Declare only what the service really supports; the interface hides
 * the rest. Never retry inside draw(): a repeat is a second charge.
 */
export interface ImageProvider {
  info: ProviderInfo;
  /** Highest possible charge in micro-USD. Return null if unknown: it will not be sent. */
  ceiling(request: DrawRequest): number | null;
  draw(input: DrawInput, signal: AbortSignal): Promise<DrawResult>;
  /** Optional: split a finished picture into figure and background. Null when it can’t. */
  separate?(recipe: string): Promise<{ back: Buffer; front: Buffer } | null>;
}
/** Throw this when the service certainly refused the request and did not charge. */
export class ProviderRefused extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
