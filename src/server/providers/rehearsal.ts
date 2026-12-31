export const OUTCOMES = ["ok", "fail", "refused", "lost"] as const;
export type Outcome = typeof OUTCOMES[number];
let outcome: Outcome = "ok";
export const nextOutcome = () => outcome;
/** Lets problems be practised. Applies to one request. */
export function rehearse(value: Outcome) { outcome = value; }
export function takeOutcome() { const now = outcome; outcome = "ok"; return now; }
