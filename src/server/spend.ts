import { toMicro, type Caps, type Spend } from "../domain/budget.ts";
import { Invalid } from "../domain/strip.ts";
import { one, run } from "./db.ts";

export class Refused extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
export const isCost = (micro: unknown): micro is number => typeof micro === "number" && Number.isSafeInteger(micro) && micro >= 0;
export const liveEnabled = () => process.env.ENABLE_LIVE_AI === "true";
export const caps = (): Caps => ({ request: toMicro(process.env.MAX_REQUEST_USD), daily: toMicro(process.env.MAX_DAILY_USD),
  monthly: toMicro(process.env.MAX_MONTHLY_USD), trial: toMicro(process.env.MAX_TRIAL_USD) });

// One budget for everything: conversation and pictures draw on the same limits.
const ALL = "(SELECT reserved,settled,costState,errorCode,COALESCE(startedAt,createdAt) chargedAt,'pictures' part FROM jobs UNION ALL SELECT reserved,settled,costState,errorCode,createdAt chargedAt,'conversation' FROM ai_calls)";
/** Settled cost plus everything still on hold. Holds count until they are resolved, whatever the date. */
export function spending(now = Date.now()): Spend & { held: number; settled: number; parts: { conversation: number; pictures: number } } {
  const d = new Date(now), day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const held = one<{ n: number }>(`SELECT COALESCE(SUM(reserved),0) n FROM ${ALL} WHERE costState IN ('reserved','unconfirmed')`)!.n;
  const since = (t: number, part = "%") => one<{ n: number }>(`SELECT COALESCE(SUM(settled),0) n FROM ${ALL} WHERE costState='settled' AND chargedAt>=? AND part LIKE ?`, t, part)!.n;
  const settled = since(0);
  return { daily: since(day) + held, monthly: since(month) + held, trial: settled + held, held, settled, parts: { conversation: since(0, "conversation"), pictures: since(0, "pictures") } };
}
const UNREVIEWED_OVERRUN = "(costState='settled' AND settled>reserved AND errorCode IS NOT 'reviewed')";
export const overran = () => !!one(`SELECT 1 FROM ${ALL} WHERE ${UNREVIEWED_OVERRUN}`);
/** The creator checked the provider's own record and enters what it says. */
export function settle(id: string, micro: number) {
  if (!isCost(micro)) throw new Invalid("Enter the amount in dollars.");
  for (const table of ["jobs", "ai_calls"]) if (run(`UPDATE ${table} SET settled=?, costState='settled', errorCode='reviewed' WHERE id=? AND (costState='unconfirmed' OR ${UNREVIEWED_OVERRUN})`, micro, id).changes) return;
  throw new Refused("settled", "This cost is already settled.");
}
