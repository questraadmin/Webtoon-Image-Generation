// All money is integer micro-USD. $1 = 1_000_000.
export type Caps = { request: number; daily: number; monthly: number; trial: number };
export type Spend = { daily: number; monthly: number; trial: number };
export type Refusal = { code: "live-off" | "no-price" | "request-cap" | "daily-cap" | "monthly-cap" | "trial-cap"; message: string };

export const usd = (micro: number) => "$" + (micro / 1e6).toFixed(micro > 0 && micro < 1e4 ? 4 : 2);
export const toMicro = (value: string | undefined) => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n * 1e6) : 0;
};

/** Decide whether a request may be sent. Free requests always pass; unknown prices never do. */
export function checkBudget(estimate: number | null, paid: boolean, live: boolean, caps: Caps, spent: Spend): Refusal | null {
  if (!paid) return null;
  if (!live) return { code: "live-off", message: "Paid generation is switched off on this computer." };
  if (estimate === null || !Number.isSafeInteger(estimate) || estimate <= 0) {
    return { code: "no-price", message: "The cost of this request is unknown, so it was not sent." };
  }
  if (estimate > caps.request) return { code: "request-cap", message: `This could cost ${usd(estimate)}. The limit for one request is ${usd(caps.request)}.` };
  for (const period of ["daily", "monthly", "trial"] as const) {
    if (spent[period] + estimate > caps[period]) {
      return { code: `${period}-cap`, message: `This would pass the ${period} limit of ${usd(caps[period])}. ${usd(spent[period])} is already spent or reserved.` };
    }
  }
  return null;
}
