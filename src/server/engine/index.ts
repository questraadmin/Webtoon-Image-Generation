import { imageProvider } from "../providers/index.ts";
import { simulatedCritic, simulatedDirector, simulatedStyleReader } from "../simulated/director.ts";
import type { EnginePart } from "../../domain/types.ts";
import { projectMemory } from "./memory.ts";
import type { Engine } from "./ports.ts";
import { libraryRetriever } from "../library.ts";

// Swap any part here. The app never imports a part directly.
const standard: Engine = { memory: projectMemory, director: simulatedDirector, retriever: libraryRetriever, style: simulatedStyleReader, critic: simulatedCritic };
let active = standard;
export const engine = () => active;
/** Tests and future services replace one part at a time. */
export const setEngine = (parts: Partial<Engine> | null) => { active = parts ? { ...standard, ...parts } : standard; };
export const engineParts = (): EnginePart[] => { const { memory, director, retriever, style, critic } = active, image = imageProvider().info; return [memory.info, director.info, retriever.info, { id: image.id, name: "Pictures", simulated: !!image.simulated || image.placeholder, does: "Draws characters and scenes" }, style.info, critic.info]; };
