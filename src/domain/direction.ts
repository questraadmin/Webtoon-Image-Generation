// How a picture is staged. The Visual Director suggests it, the creator can
// change it, and whatever draws the picture receives it.

export const SHOTS = [["establishing", "Whole place"], ["wide", "Whole body"], ["medium", "Waist up"], ["close", "Face"], ["eyes", "Just the eyes"], ["detail", "An object"]] as const;
export const ANGLES = [["level", "Eye level"], ["low", "From below"], ["high", "From above"], ["tilted", "Tilted"], ["behind", "From behind"]] as const;
export const ENERGIES = [["still", "Still"], ["moving", "Moving"], ["impact", "Impact"]] as const;
export const MOODS = ["calm", "happy", "guilty", "angry", "scared", "sad", "surprised", "determined"] as const;
export const TIMES = ["morning", "day", "sunset", "night"] as const;
export const WEATHERS = ["clear", "rain", "snow", "mist"] as const;
export type Shot = typeof SHOTS[number][0]; export type Angle = typeof ANGLES[number][0]; export type Energy = typeof ENERGIES[number][0];
export type MoodName = typeof MOODS[number]; export type TimeName = typeof TIMES[number]; export type WeatherName = typeof WEATHERS[number];
export type Direction = { shot: Shot; angle: Angle; energy: Energy; mood: MoodName; time: TimeName; weather: WeatherName };
const has = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);
export function parseDirection(v: unknown): Direction | null {
  if (!v || typeof v !== "object") return null;
  const d = v as Direction;
  return has(SHOTS.map(x => x[0]), d.shot) && has(ANGLES.map(x => x[0]), d.angle) && has(ENERGIES.map(x => x[0]), d.energy) && has(MOODS, d.mood) && has(TIMES, d.time) && has(WEATHERS, d.weather)
    ? { shot: d.shot, angle: d.angle, energy: d.energy, mood: d.mood, time: d.time, weather: d.weather } : null;
}
/** What the Visual Director hands back for one picture. */
export type Advice = { direction: Direction; why: string; lighting: string; composition: string; pose: string; references: { id: string; title: string; category: string; why: string }[] };
/** One suggestion about the whole chapter. `patch` is applied only if the creator agrees. */
export type Note = { id: string; panelId: string; title: string; why: string; patch: { gap?: number; h?: number; shot?: Shot } };
export type Check = { id: string; name: string; ok: boolean; note: string };
export type Review = { checks: Check[]; summary: string; fix: string };

const find = <T extends string>(text: string, table: [T, RegExp][]) => table.find(([, r]) => r.test(text))?.[0];
export const moodFrom = (t: string) => find<MoodName>(t, [["scared", /\b(scared|afraid|terrif\w*|panic\w*|fear\w*|trembl\w*|slips?|falls?|no, no)\b/i], ["angry", /\b(angr\w*|furious|rage|shouts?|glares?|snarls?|yells?)\b/i], ["surprised", /\b(surpris\w*|gasps?|shock\w*|startl\w*|suddenly|stunned|realis\w*|realiz\w*|freezes)\b/i], ["sad", /\b(sad\w*|cr(y|ies|ying)|tears?|alone|lonely|mourn\w*|sobs?|weeps?)\b/i], ["guilty", /\b(guilt\w*|asham\w*|sorry|regret\w*|hides?)\b/i], ["happy", /\b(happ\w*|smil\w*|laugh\w*|grins?|joy\w*|relie[fv]\w*|warm)\b/i], ["determined", /\b(determin\w*|resolv\w*|ready|stands? firm|decides?|promises?|jumps?|leaps?|runs?|fights?|grabs?|climbs?)\b/i]]);
export const shotFrom = (t: string) => find<Shot>(t, [["eyes", /\b(eyes? (widen|narrow|open|only)|just (her|his|the|their) eyes|extreme close)\b/i], ["detail", /\b(close[- ]?up of (a|an|the)|insert|in (her|his|their) (hand|palm)|on the (table|desk|floor|ground)|(the|a|an) (jar|key|letter|sword|book|lantern|radio|clock)\b(?=[^.]{0,24}\b(glows?|sits?|lies|falls?|rolls?|stops?|ticks?|hums?|shines?|cracks?)))/i], ["close", /\b(close[- ]?up|closer|face|whispers?|tear|smiles?|stares?|looks? (up|down|at|back)|realis\w*|realiz\w*|expression|speaker)\b/i], ["establishing", /\b(establish\w*|skyline|wide (view|shot)|overlook\w*|the (city|town|village|street|harbour|forest|station)\b[^.]{0,30}\b(sleeps?|wakes?|glows?|stretch\w*)|rooftops|opens? on|above the)\b/i], ["wide", /\b(runs?|leaps?|jumps?|falls?|fights?|climbs?|chases?|slips?|dances?|walks?|enters?|arrives?|whole body|stands?)\b/i]]);
export const energyFrom = (t: string) => find<Energy>(t, [["impact", /\b(explod\w*|crash\w*|slams?|shatter\w*|strikes?|hits?|bursts?|erupts?|smash\w*)\b/i], ["moving", /\b(runs?|leaps?|jumps?|falls?|slips?|chases?|swings?|fights?|dash\w*|flies|climbs?|grabs?|dynamic|faster|action)\b/i], ["still", /\b(still|quiet\w*|silen\w*|calm\w*|waits?)\b/i]]);
export const angleFrom = (t: string) => find<Angle>(t, [["behind", /\b(from behind|her back|his back|walks? away|looks? out|watches|overlook\w*)\b/i], ["low", /\b(from below|low angle|tower\w*|looms?|giant|huge)\b/i], ["high", /\b(from above|high angle|bird'?s|small and|looks? down on|alone)\b/i], ["tilted", /\b(tilt\w*|dutch|unsteady|dizzy|slips?|chaos)\b/i], ["level", /\b(eye level|straight on)\b/i]]);
