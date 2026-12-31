import { setTimeout as wait } from "node:timers/promises";
import { takeOutcome } from "./rehearsal.ts";
import { simulatedArtist } from "./simulated.ts";
import { ProviderRefused, type ImageProvider } from "./types.ts";

export { nextOutcome, rehearse, OUTCOMES } from "./rehearsal.ts";

/** No model and no network. Returns plain grey blocks so the workflow can be used today. */
const placeholder: ImageProvider = {
  info: { id: "placeholder", name: "Placeholder blocks", model: "none", paid: false, placeholder: true,
    methods: ["direct", "rough", "refine", "region"], maxCount: 4 },
  ceiling: () => 0,
  async draw(input, signal) {
    const result = takeOutcome();
    await wait(Number(process.env.PLACEHOLDER_DELAY_MS ?? 1200), undefined, { signal });
    if (result === "fail" || result === "refused") throw new ProviderRefused("rehearsed", "Rehearsed failure. Nothing was drawn.");
    if (result === "lost") throw new Error("Rehearsed lost connection.");
    return { cost: 0, drawn: Array.from({ length: input.count }, (_, i) => ({ image: null, tone: (i + 1) % 5 })) };
  },
};

const usual = () => process.env.MANGA_STUDIO_PICTURES === "blocks" ? placeholder : simulatedArtist;
let active: ImageProvider | null = null;
export const imageProvider = () => active ?? usual();
/** Tests use this to stand in for a paid service. */
export const setProvider = (next: ImageProvider | null) => { active = next; };
