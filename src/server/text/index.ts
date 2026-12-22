import { openai } from "./openai.ts";
import { together } from "./together.ts";
import type { TextProvider } from "./types.ts";

// The two candidates being compared. Nothing here is a chosen winner, and the
// app never switches between them by itself.
const builtIn: TextProvider[] = [
  openai("luna", "gpt-6-luna", "GPT-6 Luna", { input: .10, cached: .01, cacheWrite: .125, output: .50 }),
  together("glm-flash", "zai-org/GLM-5.3-Flash", "GLM-5.3-Flash", { input: .15, cached: .03, cacheWrite: .15, output: .50 }),
];
let providers = builtIn, first = "offline";
export const textProviders = () => providers;
export const textProvider = (id: string) => providers.find(p => p.info.id === id) ?? null;
/** What a new project starts with. Always the offline helper in the installed app. */
export const defaultPartner = () => first;
/** For tests and other hosts. */
export function setTextProviders(next: TextProvider[] | null, startWith = "offline") { providers = next ?? builtIn; first = startWith; }
