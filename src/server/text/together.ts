import { ProviderRefused } from "../providers/types.ts";
import { baseUrl, count, request } from "./http.ts";
import type { TextProvider } from "./types.ts";

type Body = { model?: string; choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cached_tokens?: number; prompt_tokens_details?: { cached_tokens?: number }; completion_tokens_details?: { reasoning_tokens?: number }; reasoning_tokens?: number } };
const root = () => baseUrl("TOGETHER_BASE_URL", "https://api.together.ai/v1"), key = () => process.env.TOGETHER_API_KEY ?? "";

/** Together chat completions. Prices and settings: docs.together.ai, read 23 December 2026. */
export const together = (id: string, model: string, name: string, price: TextProvider["price"]): TextProvider => ({
  info: { id, name, company: "Together AI", model, paid: true, terms: "Together says new accounts don’t store prompts and never train on them without opting in. Check that Prompt Storage is off: stored prompts from June and July 2026 were leaked." },
  // This model always thinks before it answers. "low" keeps that short; it shares the same output limit.
  price, priceChecked: "2026-12-23", maxOutput: 4000, effort: "low",
  blocked: () => key() ? null : "Needs a Together key",
  async send({ turns, schema, maxOutput, effort }, signal) {
    const data = await request("Together AI", root() + "/chat/completions", key(), { model, max_tokens: maxOutput, reasoning_effort: effort, stream: false,
      messages: turns, response_format: { type: "json_schema", json_schema: { name: "creative_reply", schema } } }, signal) as Body;
    const choice = data.choices?.[0], u = data.usage;
    // Only the answer is read. The model's private reasoning is neither shown nor stored.
    return { text: choice?.message?.content ?? "", model: data.model ?? model, cutShort: choice?.finish_reason === "length",
      usage: u && Number.isSafeInteger(u.prompt_tokens) && Number.isSafeInteger(u.completion_tokens) ? { input: count(u.prompt_tokens), cached: count(u.prompt_tokens_details?.cached_tokens ?? u.cached_tokens), cacheWrite: 0,
        output: count(u.completion_tokens), reasoning: count(u.completion_tokens_details?.reasoning_tokens ?? u.reasoning_tokens) } : null };
  },
  async check() {
    if (!key()) throw new ProviderRefused("no-key", "Add a Together key first.");
    const list = await request("Together AI", root() + "/models", key(), null, AbortSignal.timeout(20_000)) as unknown;
    const models = (Array.isArray(list) ? list : (list as { data?: unknown[] }).data ?? []) as { id?: string }[];
    if (!models.some(m => m.id === model)) throw new ProviderRefused("no-model", `The key works, but Together doesn’t list ${name} for this account yet.`);
    return `The key works and ${name} is listed for this account.`;
  },
});
