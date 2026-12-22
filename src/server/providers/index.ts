import { setTimeout as wait } from "node:timers/promises";
import { ProviderRefused, type ImageProvider } from "./types.ts";

let outcome: "ok" | "fail" | "lost" = "ok";
export const nextOutcome = () => outcome;
/** Lets the diagnostics page rehearse failures. Applies to one request. */
export function rehearse(value: typeof outcome) { outcome = value; }

/** No model and no network. Returns plain grey blocks so the workflow can be used today. */
const placeholder: ImageProvider = {
  info: { id: "placeholder", name: "Placeholder blocks", model: "none", paid: false, placeholder: true,
    methods: ["direct", "rough", "refine", "region"], maxCount: 4 },
  ceiling: () => 0,
  async draw(input, signal) {
    const result = outcome;
    outcome = "ok";
    await wait(Number(process.env.PLACEHOLDER_DELAY_MS ?? 1200), undefined, { signal });
    if (result === "fail") throw new ProviderRefused("rehearsed", "Rehearsed failure. Nothing was drawn.");
    if (result === "lost") throw new Error("Rehearsed lost connection.");
    return { cost: 0, drawn: Array.from({ length: input.count }, (_, i) => ({ image: null, tone: (i + 1) % 5 })) };
  },
};

let active: ImageProvider = placeholder;
export const imageProvider = () => active;
/** Tests use this to stand in for a paid service. */
export const setProvider = (next: ImageProvider | null) => { active = next ?? placeholder; };
