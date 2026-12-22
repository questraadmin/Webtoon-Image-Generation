import type { Price, Turn, Usage } from "../../domain/text.ts";

export type TextRequest = { turns: Turn[]; schema: object; maxOutput: number; effort: string };
export type TextAnswer = { text: string; usage: Usage | null; model: string; cutShort: boolean };
/** One conversation model. Never retry inside send(): a repeat is a second charge. */
export interface TextProvider {
  info: { id: string; name: string; company: string; model: string; paid: boolean; terms: string };
  /** Null blocks every request, because an unknown price can't be limited. */
  price: Price | null;
  priceChecked: string;
  maxOutput: number;
  effort: string;
  /** Why it can't be used right now, or null when it can. */
  blocked(): string | null;
  send(request: TextRequest, signal: AbortSignal): Promise<TextAnswer>;
  /** Asks the service whether the key works and the model is offered. Uses no tokens. */
  check?(): Promise<string>;
}
