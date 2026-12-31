import { staging } from "../../domain/cast.ts";
import { angleFrom, energyFrom, moodFrom, shotFrom, type Direction, type Note, type Review, type Shot } from "../../domain/direction.ts";
import type { Category } from "../../domain/library.ts";
import { LOOKS } from "../../domain/looks.ts";
import type { ArtCritic, StyleReader, VisualDirector } from "../engine/ports.ts";
import { mainColours } from "../raster.ts";
import { rgb } from "./colour.ts";
import type { Recipe } from "./picture.ts";

// Simulated direction and criticism. These follow written rules about staging and
// pacing. They read words and layout; they do not look at pictures.

const LIGHT: Record<string, string> = { night: "Dark overall, with one warm source to lead the eye", sunset: "Low light from one side, long shadows", morning: "Soft light, pale shadows", day: "Clear, even light" };
const POSE: Record<Direction["energy"], string> = { still: "Weight settled, small gesture", moving: "Off balance, mid-step, cloth trailing", impact: "Caught at the moment of contact" };
const FRAME: Record<Shot, string> = { establishing: "Place first, figure small. Leave the sky open for narration", wide: "Whole body in frame, with space in the direction they’re moving", medium: "Head in the top third, hands visible, room beside them for words", close: "Eyes on the upper third, nothing competing behind", eyes: "A thin strip. Nothing but the eyes", detail: "One object, plain background" };
export const simulatedDirector: VisualDirector = {
  info: { id: "rules-director", name: "Visual Director", simulated: true, does: "Suggests framing, light and pacing" },
  async advise({ brief, before, earlier, facts, find }) {
    const place = facts.find(f => f.kind === "place" && new RegExp(f.title.split(" ").at(-1)!.replace(/\W/g, "."), "i").test(brief)) ?? facts.find(f => f.kind === "place"), reasons: string[] = [], at = staging(brief, earlier, place?.values);
    const energy = energyFrom(brief) ?? "still", mood = moodFrom(brief) ?? "calm";
    let shot = shotFrom(brief) ?? (energy !== "still" ? "wide" : mood !== "calm" ? "close" : "medium");
    const last = before?.direction?.shot ?? (before ? shotFrom(before.brief) ?? "medium" : null);
    if (!before && !shotFrom(brief)) { shot = "establishing"; reasons.push("It’s the first picture, so show where we are"); }
    else if (last === shot && ["medium", "close", "wide"].includes(shot)) { shot = shot === "medium" ? "close" : shot === "close" ? "medium" : "medium"; reasons.push("The picture above is framed the same way, so this one changes"); }
    else reasons.push({ establishing: "The words are about the place", wide: "The words are about what the body does", medium: "Two things matter here, the face and the hands", close: "The words are about a feeling", eyes: "Only the eyes matter here", detail: "The object is the point" }[shot]);
    const angle = angleFrom(brief) ?? (energy === "moving" ? "tilted" : "level"); if (angle === "tilted" && energy === "moving") reasons.push("a tilt adds unease"); if (angle === "low") reasons.push("seen from below, they loom");
    const direction: Direction = { shot, angle, energy, mood, time: at.time as Direction["time"], weather: at.weather as Direction["weather"] };
    const prefer: Category[] = shot === "close" || shot === "eyes" ? ["expression", "light"] : energy === "impact" ? ["combat", "camera"] : energy === "moving" ? ["pose", "camera"] : shot === "establishing" ? ["light", "composition"] : shot === "detail" ? ["material", "composition"] : ["composition", "character"];
    const hits = await find({ text: `${brief} ${shot} ${energy} ${mood} ${direction.time} ${direction.weather}`, prefer, limit: 3 });
    const why = reasons.join(", and "); return { direction, why: why[0].toUpperCase() + why.slice(1) + ".", lighting: LIGHT[direction.time] + (direction.weather === "rain" ? ". Wet ground doubles every light" : ""), composition: FRAME[shot], pose: POSE[energy],
      references: hits.map(({ entry: e, why }) => ({ id: e.id, title: e.title, category: e.category, why })) };
  },
  async reviewChapter({ strip }) {
    const notes: Note[] = [], all = strip.sequences.flatMap(q => q.panels.map((p, i) => ({ p, i, q }))), shot = (x: typeof all[number]) => x.p.direction?.shot ?? shotFrom(x.p.brief) ?? "medium", add = (n: Omit<Note, "id">) => notes.push({ id: `${n.panelId}-${notes.length}`, ...n });
    for (const [n, x] of all.entries()) {
      const big = /!|\b(suddenly|huge|reveals?|leaps?|slams?|slips?|rises)\b/i.test(x.p.brief), prev = all[n - 1];
      if (big && x.i > 0 && x.p.gap < 220) add({ panelId: x.p.id, title: "Hold your breath before this one", why: "A longer scroll makes the reader wait for the big moment.", patch: { gap: 300 } });
      if (big && x.p.h < 800) add({ panelId: x.p.id, title: "Give this moment more height", why: "It fills a phone screen, so nothing else competes with it.", patch: { h: 1100 } });
      if (prev && all[n + 1] && shot(prev) === shot(x) && shot(all[n + 1]) === shot(x) && !x.p.locked) add({ panelId: x.p.id, title: "Three in a row are framed the same", why: "Move this one closer so that the eye has something new.", patch: { shot: shot(x) === "close" ? "wide" : "close" } });
      if (x.i > 0 && x.p.gap >= 0 && x.p.gap < 24 && x.p.w === 800) add({ panelId: x.p.id, title: "These two run together", why: "A small space tells the reader that time has passed.", patch: { gap: 70 } });
    }
    return notes.slice(0, 6);
  },
};

export const simulatedCritic: ArtCritic = {
  info: { id: "rules-critic", name: "Quality check", simulated: true, does: "Checks each take against the brief" },
  async review({ request, recipe, words }) {
    if (!recipe) return null;
    const r = JSON.parse(recipe) as Recipe, checks: Review["checks"] = [], add = (id: string, name: string, ok: boolean, good: string, bad: string) => checks.push({ id, name, ok, note: ok ? good : bad });
    const who = r.people[0]?.name;
    if (request.note && request.note !== request.brief) add("note", "Follows your note", !(r.patch ? r.patch.recipe.lost : r.lost), "Changed what you asked", "The simulated artist didn’t understand that note, so it only tried again. It knows distance, time, weather, place, pose and feeling");
    if (r.people.length || r.creatures.length) add("match", "Looks like the sheet", !r.drift, "Hair, eyes and clothes match", `${who ?? "The character"}’s hair colour has drifted from the sheet`);
    if (r.kind === "scene") {
      add("brief", "Shows what you asked", !r.missing.length, r.people.length ? `${[...r.people, ...r.creatures].map(x => x.name).join(" and ")} ${r.people.length + r.creatures.length > 1 ? "are" : "is"} in it` : "The place is clear", `${r.missing.join(" and ")} isn’t in the picture`);
      const { shot } = r.direction, small = (shot === "wide" || shot === "establishing") && r.people.length > 0 && request.width < 480; add("phone", "Reads on a phone", !small, "The subject is large enough", "The figure is small at phone size. A wider picture or a closer view would help");
      const tight = words > 0 && (shot === "eyes" || shot === "close" && request.height < 520 || r.people.length > 2); add("words", "Room for the words", !tight, words ? "There’s space beside the subject" : "Plenty, if you add some", "A bubble would cover a face. Pull back or make the picture taller");
    }
    const bad = checks.filter(c => !c.ok); return { checks, summary: bad.length ? bad[0].note + "." : "Nothing to fix.", fix: bad[0]?.id === "match" ? "Match the character sheet" : bad[0]?.id === "phone" ? "Move closer" : bad[0]?.id === "words" ? "Pull back to leave room for words" : "" };
  },
};

const spread = (c: string) => { const v = rgb(c); return Math.max(...v) - Math.min(...v); }, light = (c: string) => rgb(c).reduce((n, x) => n + x, 0) / 3, warmth = (c: string) => { const [r, , b] = rgb(c); return r - b; };
export const simulatedStyleReader: StyleReader = {
  info: { id: "colour-reader", name: "Style reading", simulated: true, does: "Reads colours from your moodboard" },
  async read({ pictures, notes, story }) {
    const found = (await Promise.all(pictures.slice(0, 8).map(p => mainColours(p, 4)))).flat(), palette: string[] = [];
    for (const c of found.sort((a, b) => spread(b) - spread(a))) if (palette.length < 5 && palette.every(x => rgb(x).some((v, i) => Math.abs(v - rgb(c)[i]) > 38))) palette.push(c);
    const mean = (f: (c: string) => number) => found.reduce((n, c) => n + f(c), 0) / (found.length || 1), dark = mean(light) < 95, warm = mean(warmth) > 14, vivid = mean(spread) > 90, said = [...notes, story].join(" ").toLowerCase();
    const lookId = /\b(paint|watercolou?r|storybook|gouache)/.test(said) ? "storybook" : /\b(ink|bold|graphic|heavy line)/.test(said) ? "bold" : dark ? vivid ? "neon" : "moonlit" : warm ? vivid ? "film" : "storybook" : vivid ? "bold" : "daylight";
    return { lookId, palette, summary: `${dark ? "Mostly dark" : "Mostly light"}, ${warm ? "warm" : "cool"} and ${vivid ? "vivid" : "restrained"}. Closest to ${LOOKS.find(l => l.id === lookId)!.name}.` };
  },
};
