import type { DrawRequest, ProviderInfo } from "../../domain/types.ts";

export type Drawn = {
  /** Encoded picture, or null for a grey placeholder block. */
  image: Buffer | null;
  tone: number;
};
export type DrawInput = DrawRequest & {
  /** Reference pictures the creator has allowed to leave this computer. */
  references: { id: string; mime: string; bytes: () => Promise<Buffer> }[];
  /** The picture being refined, for "refine" and "region". */
  parent: { mime: string; bytes: () => Promise<Buffer> } | null;
  /** Approved story facts the creator chose to include. */
  facts: { kind: string; title: string; body: string }[];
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
}
/** Throw this when the service certainly refused the request and did not charge. */
export class ProviderRefused extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
