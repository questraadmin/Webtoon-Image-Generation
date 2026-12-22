import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Task } from "../domain/text.ts";
import { Invalid } from "../domain/strip.ts";
import { run } from "./db.ts";

const root = () => join(/* turbopackIgnore: true */ process.cwd(), "instructions");
export const instructionSets = () => existsSync(root()) ? readdirSync(root(), { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(root(), d.name, "partner.md"))).map(d => d.name).sort() : [];

/**
 * Creative guidance is written by GPT and the founder as plain files. The exact
 * text used is kept with a fingerprint, so any answer can be traced to its words.
 */
export function instructions(set: string, task: Task): { set: string; task: Task; hash: string; text: string } {
  if (!instructionSets().includes(set)) throw new Invalid(`There’s no instruction set called “${set.slice(0, 60)}”.`);
  const read = (name: string) => { const file = join(root(), set, name); return existsSync(file) ? readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "").trim() : ""; };
  const text = [read("partner.md"), read(`${task}.md`)].filter(Boolean).join("\n\n");
  if (Buffer.byteLength(text) > 40_000) throw new Invalid("Those instructions are over 40 KB. Shorten them.");
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
  run("INSERT OR IGNORE INTO instruction_versions VALUES(?,?,?,?,?)", hash, set, task, text, Date.now());
  return { set, task, hash, text };
}
