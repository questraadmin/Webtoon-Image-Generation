import { ProviderRefused } from "../providers/types.ts";
import { baseUrl, count, request } from "./http.ts";
import type { TextProvider } from "./types.ts";

type Part = { type?: string; text?: string; refusal?: string };
type Body = { model?: string; status?: string; output?: { type?: string; content?: Part[] }[];
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } } };
const root = () => baseUrl("OPENAI_BASE_URL", "https://api.openai.com/v1"), key = () => process.env.OPENAI_API_KEY ?? "";

/** OpenAI Responses API. Prices: developers.openai.com, read 23 December 2026. */
export const openai = (id: string, model: string, name: string, price: TextProvider["price"]): TextProvider => ({
  info: { id, name, company: "OpenAI", model, paid: true, terms: "OpenAI says API content isn’t used for training unless you opt in, and is kept in abuse-monitoring logs for up to 30 days." },
  price, priceChecked: "2026-12-23", maxOutput: 4000, effort: "low",
  blocked: () => key() ? null : "Needs an OpenAI key",
  async send({ turns, schema, maxOutput, effort }, signal) {
    const data = await request("OpenAI", root() + "/responses", key(), { model, store: false, max_output_tokens: maxOutput, reasoning: { effort },
      input: turns.map(t => ({ role: t.role, content: t.content })), text: { format: { type: "json_schema", name: "creative_reply", strict: true, schema } } }, signal) as Body;
    const parts = (data.output ?? []).flatMap(o => o.type === "message" ? o.content ?? [] : []), refusal = parts.find(p => p.type === "refusal")?.refusal, u = data.usage;
    return { text: refusal ? JSON.stringify({ reply: refusal, proposals: [] }) : parts.filter(p => p.type === "output_text").map(p => p.text ?? "").join(""), model: data.model ?? model, cutShort: data.status === "incomplete",
      usage: u && Number.isSafeInteger(u.input_tokens) && Number.isSafeInteger(u.output_tokens) ? { input: count(u.input_tokens), cached: count(u.input_tokens_details?.cached_tokens), cacheWrite: count(u.input_tokens_details?.cache_write_tokens),
        output: count(u.output_tokens), reasoning: count(u.output_tokens_details?.reasoning_tokens) } : null };
  },
  async check() {
    if (!key()) throw new ProviderRefused("no-key", "Add an OpenAI key first.");
    await request("OpenAI", `${root()}/models/${encodeURIComponent(model)}`, key(), null, AbortSignal.timeout(20_000));
    return `The key works and ${name} is offered to this account.`;
  },
});
