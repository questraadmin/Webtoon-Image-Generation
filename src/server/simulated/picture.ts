import { settingFrom, staging, timeFrom, weatherFrom } from "../../domain/cast.ts";
import { angleFrom, energyFrom, moodFrom, shotFrom, type Direction } from "../../domain/direction.ts";
import { lookById, type LookChoice } from "../../domain/looks.ts";
import { LIFT } from "../../domain/strip.ts";
import { rasterise } from "../raster.ts";
import { fade, glow, mix, painter, type Paint } from "./colour.ts";
import { creature, figure, prop, type Facing, type Mood, type Pose, type Values } from "./figure.ts";
import { scenery, type Setting } from "./scenery.ts";

/** Everything needed to draw one simulated picture again, or to change one thing about it. */
export type Recipe = {
  kind: "scene" | "sheet"; seed: number; look: string | null; palette: string[]; w: number; h: number; setting: Setting; direction: Direction;
  people: { id: string; name: string; v: Values; pose: Pose }[]; creatures: { id: string; name: string; v: Values }[]; object: { name: string; form: string; color: string; glow: string } | null;
  rough: boolean; drift: boolean; /** Leaves the left side clear for lettering. */ words?: number; slot?: string; missing: string[]; /** The last note asked for something this artist doesn’t know how to change. */ lost?: boolean; patch?: { region: Region; recipe: Recipe };
};
type Region = { x: number; y: number; w: number; h: number };
export type Fact = { id: string; kind: string; title: string; body: string; values: Values };

const poseFrom = (t: string): Pose | null => ([["run", /\b(runs?|chases?|dash\w*|hurr\w*|flees?)\b/i], ["leap", /\b(leaps?|jumps?|falls?|slips?|flies)\b/i], ["reach", /\b(reach\w*|grabs?|climbs?|catch\w*|hangs?)\b/i], ["point", /\b(points?|shouts?|orders?|blames?)\b/i], ["guard", /\b(fights?|blocks?|swings?|sword|attack\w*|guards?)\b/i], ["crouch", /\b(crouch\w*|kneels?|hides?|sneaks?|picks? up)\b/i], ["hold", /\b(holds?|carr\w*|opens?|reads?|winds?|clutch\w*)\b/i]] as [Pose, RegExp][]).find(([, r]) => r.test(t))?.[0] ?? null;
const OBJECTS = /\b(sword|lantern|book|key|jar|radio|letter|clock)s?\b/i, BEASTS = /\b(cat|fox|dog|bird|dragon|slime|ghost|beast|monster)s?\b/i;
const named = (text: string, title: string) => title.split(/\s+/).filter(w => w.length > 2 && !/^(the|and|old|inspector|captain|doctor|her|his|little)$/i.test(w)).some(w => new RegExp(`\\b${w.replace(/[^\p{L}\p{N}]/gu, ".")}\\b`, "iu").test(text));

export function sceneRecipe(input: { brief: string; facts: Fact[]; direction: Direction | null; look: LookChoice; w: number; h: number; seed: number; rough?: boolean; drift?: boolean; earlier?: string[]; words?: number }): Recipe {
  const { brief, facts } = input, cast = facts.filter(f => f.kind === "character"), beasts = facts.filter(f => f.kind === "creature"), places = facts.filter(f => f.kind === "place"), things = facts.filter(f => f.kind === "object");
  const place = places.find(x => named(brief, x.title)) ?? places[0], shot = input.direction?.shot ?? shotFrom(brief) ?? "medium";
  let people = cast.filter(c => named(brief, c.title));
  // “She” and “he” mean the lead, unless someone is named.
  if (!people.length && /\b(she|he|they|her|his|him|girl|boy|woman|man|thief|hero|speaker|someone|face|eyes)\b/i.test(brief)) people = cast.filter(c => c.values.part === "lead").concat(cast).slice(0, 1);
  else if (people.length === 1 && /\b(him|her|them|each other|together|both)\b/i.test(brief) && cast.length > 1 && /\b(at|to|with|between|facing|and) (him|her|them|each)|together|both\b/i.test(brief)) people = [...people, cast.find(c => c.id !== people[0].id)!];
  const creatures = beasts.filter(c => named(brief, c.title)).map(c => ({ id: c.id, name: c.title, v: c.values })), beast = brief.match(BEASTS)?.[1].toLowerCase();
  if (!creatures.length && beast) { const own = beasts.find(b => b.values.form === beast || beast === "monster" && b.values.part === "enemy"); creatures.push(own ? { id: own.id, name: own.title, v: own.values } : { id: "", name: beast, v: { form: beast === "monster" ? "beast" : beast, color: ["black", "red", "white"][input.seed % 3], eyes: "gold", part: beast === "monster" || beast === "beast" ? "enemy" : "pet" } }); }
  const thing = things.find(t => named(brief, t.title)), form = brief.match(OBJECTS)?.[1].toLowerCase();
  const object = thing ? { name: thing.title, form: thing.values.form, color: thing.values.color, glow: thing.values.glow } : form ? { name: form, form, color: "mustard", glow: /\bglow|shin|light\b/i.test(brief) ? "strong" : "none" } : shot === "detail" && things[0] ? { name: things[0].title, form: things[0].values.form, color: things[0].values.color, glow: things[0].values.glow } : null;
  const at = staging(brief, input.earlier ?? [], place?.values), setting = at.setting as Setting;
  const d: Direction = input.direction ?? { shot, angle: angleFrom(brief) ?? "level", energy: energyFrom(brief) ?? "still", mood: moodFrom(brief) ?? "calm", time: at.time as Direction["time"], weather: at.weather as Direction["weather"] };
  const missing = facts.filter(f => ["character", "creature"].includes(f.kind) && named(brief, f.title) && ![...people.slice(0, 3), ...creatures].some(x => x.id === f.id)).map(f => f.title);
  return { kind: "scene", seed: input.seed, look: input.look.id, palette: input.look.palette, w: input.w, h: input.h, setting, direction: d,
    people: people.slice(0, 3).map((c, i) => ({ id: c.id, name: c.title, v: c.values, pose: poseFrom(brief) && i === 0 ? poseFrom(brief)! : d.energy === "moving" ? i ? "run" : "leap" : d.energy === "impact" ? "guard" : object && i === 0 ? "hold" : "stand" })),
    creatures: creatures.slice(0, 2), object, words: input.words ?? 0, rough: !!input.rough, drift: !!input.drift && people.length > 0, missing };
}

/** Plain-language revision notes, turned into changes to the recipe. Says what it understood. */
export function reviseRecipe(old: Recipe, note: string, seed: number): { recipe: Recipe; understood: string[] } {
  const d = { ...old.direction }, r: Recipe = { ...old, direction: d, drift: false, rough: false, patch: undefined }, understood: string[] = [];
  const set = <K extends keyof Direction>(k: K, v: Direction[K] | undefined, say: string) => { if (v && d[k] !== v) { d[k] = v; understood.push(say); } };
  if (old.drift) understood.push("matched the character sheet"); if (old.rough) understood.push("finished the rough");
  const steps: Direction["shot"][] = ["establishing", "wide", "medium", "close", "eyes"], at = steps.indexOf(d.shot);
  if (/\b(closer|zoom in|tighter)\b/i.test(note)) set("shot", steps[Math.min(4, at + 1)] ?? "close", "moved closer"); else if (/\b(wider|zoom out|further|pull back|more room|more space)\b/i.test(note)) set("shot", steps[Math.max(0, at - 1)] ?? "medium", "pulled back"); else set("shot", shotFrom(note), "changed the framing");
  set("time", timeFrom(note) as Direction["time"] | undefined, "changed the time of day"); set("weather", weatherFrom(note) as Direction["weather"] | undefined, "changed the weather"); if (/\b(no|stop the|without) (rain|snow|mist|fog)\b/i.test(note)) { d.weather = "clear"; understood.push("cleared the weather"); }
  set("mood", moodFrom(note), "changed the expression"); set("energy", energyFrom(note), "changed the energy"); set("angle", angleFrom(note), "changed the angle");
  const s = settingFrom(note); if (s && s !== r.setting) { r.setting = s as Setting; understood.push("changed the place"); }
  const pose = poseFrom(note); if (pose && r.people[0]) { r.people = r.people.map((x, i) => i ? x : { ...x, pose }); understood.push("changed the pose"); }
  r.lost = !understood.length; if (r.lost) r.seed = seed;
  return { recipe: r, understood };
}

function frame(r: Recipe, p: Paint, part: "all" | "front" | "back"): { body: string; H: number } {
  const W = 1000, H = Math.round(W * r.h / r.w), d = r.direction, tall = H > 1050, dark = d.time === "night";
  const people = r.people, n = people.length + r.creatures.length, shot = !n && (d.shot === "close" || d.shot === "eyes" || d.shot === "medium") ? r.object ? "detail" : "establishing" : d.shot === "detail" && !r.object ? "close" : d.shot;
  const horizon = { establishing: .8, wide: .8, medium: .74, close: .7, eyes: .7, detail: .7 }[shot] + (d.angle === "low" ? .08 : d.angle === "high" ? -.16 : 0), y = Math.round(Math.min(H * horizon, H - 40));
  const sc = scenery(p, r.setting, d.time, d.weather, H, y);
  const blur = shot === "close" ? 9 : shot === "eyes" || shot === "detail" ? 13 : shot === "medium" ? 3 : 0, soft = p.id(); p.defs.push(`<filter id="${soft}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${blur}"/></filter>`);
  const zoomBack = shot === "close" || shot === "eyes" || shot === "detail" ? 1.5 : shot === "medium" ? 1.22 : 1;
  // Blurring eats into the edges, so the sharp version stays underneath.
  let back = (blur ? `<g transform="translate(${W / 2} ${H * .55}) scale(${zoomBack}) translate(${-W / 2} ${-H * .55})">${sc.far}</g>` : "") + `<g${blur ? ` filter="url(#${soft})"` : ""} transform="translate(${W / 2} ${H * .55}) scale(${zoomBack}) translate(${-W / 2} ${-H * .55})">${sc.far}</g>`;

  if (d.energy !== "still" && shot !== "establishing") {
    const impact = d.energy === "impact", cx = 500, cy = H * .42, far = Math.hypot(W, H), tone = p.g(impact ? "#ff5a4a" : "#2a2f6a");
    if (impact) back += `<rect width="${W}" height="${H}" fill="${fade(p, [[0, p.g("#ffd65a")], [1, tone]])}"/>`;
    back += [...Array(impact ? 90 : 46)].map((_, i) => { const a = i / (impact ? 90 : 46) * Math.PI * 2 + p.rand() * .06, near = Math.min(W, H) * (impact ? .34 : .5) + p.rand() * 130, s = .006 + p.rand() * (impact ? .028 : .012);
      return `<path d="M${cx + Math.cos(a) * near},${cy + Math.sin(a) * near}L${cx + Math.cos(a - s) * far},${cy + Math.sin(a - s) * far}L${cx + Math.cos(a + s) * far},${cy + Math.sin(a + s) * far}Z" fill="${impact ? i % 3 ? "#fffbe8" : p.line : "#ffffff"}" opacity="${impact ? .92 : .5}"/>`; }).join("");
  }
  // ---- Figures
  const facing: Facing = d.angle === "behind" ? "back" : "front", count = Math.max(1, n), slot = (i: number) => count === 1 ? shot === "establishing" ? 640 : r.words ? shot === "wide" ? 690 : shot === "medium" ? 640 : 560 : 500 + (r.seed % 3 - 1) * 70 : 500 + (i - (count - 1) / 2) * (count === 2 ? shot === "close" ? 480 : 420 : 300);
  const place = (i: number): { x: number; y: number; s: number } => {
    const small = count > 1 ? .8 : 1;
    if (shot === "establishing") { const s = Math.min(H * .2, 190) / 520; return { x: slot(i), y: y + 34 - 455 * s, s }; }
    if (shot === "wide") { const s = Math.min(H * .74, 980) / 540 * small; return { x: slot(i), y: Math.min(y + (H - y) * .62, H - 26) - 462 * s, s }; }
    if (shot === "medium") { const s = Math.min(H * .8 / 250, 640 / 175) * (count > 1 ? .9 : 1); return { x: Math.min(slot(i), count === 1 ? 970 - 100 * s : 1000), y: H * (tall ? .3 : .2) + 74 * s, s }; }
    if (shot === "close") { const s = Math.min(H * .72 / 130, 760 / 125) * (count > 1 ? .74 : 1); return { x: slot(i), y: H * .5 + 14 * s, s }; }
    const s = Math.min(1000 * .74 / 74, H / 34); return { x: 500, y: H * .52 + 2 * s, s };
  };
  let front = "";
  const rim = dark || d.time === "sunset" ? p.g(dark ? "#8fb4ff" : "#ffc27a") : null;
  if (shot === "detail" && r.object) { const s = Math.min(H * .62, 640) / 230; front += `<ellipse cx="500" cy="${H * .5 + 118 * s}" rx="${120 * s}" ry="${15 * s}" fill="#120a1e" opacity=".34"/><g transform="translate(500 ${H * .5 + (r.object.form === "sword" ? 50 * s : 0)}) rotate(${r.seed % 9 - 4}) scale(${s})">${prop(p, r.object.form, colour(r.object.color), r.object.glow)}</g>`; }
  else {
    const order = shot === "eyes" ? people.slice(0, 1) : people;
    order.forEach((c, i) => { const at = place(i), turn = count > 1 ? (i < count / 2 ? .9 : -.9) : [-.6, 0, .6][r.seed % 3], holds = r.object && i === 0 ? { ...c.v, holds: r.object.form } : c.v;
      if (shot === "wide" || shot === "establishing") front += `<ellipse cx="${at.x}" cy="${at.y + 466 * at.s}" rx="${88 * at.s}" ry="${13 * at.s}" fill="#120a1e" opacity=".34"/>`;
      const flip = turn < 0 && c.pose !== "stand" ? -1 : 1, foe = i > 0 && c.v.part === "enemy" && d.mood === "scared";
      front += `<g transform="translate(${at.x} ${at.y}) scale(${at.s * flip} ${at.s})">${figure(p, { v: holds, pose: shot === "close" || shot === "eyes" ? "stand" : c.pose, mood: (foe ? "angry" : i && d.mood === "calm" ? c.v.mood || "calm" : i ? "calm" : d.mood === "calm" ? c.v.mood || "calm" : d.mood) as Mood, facing: i ? "front" : facing, turn: turn * flip, drift: r.drift && i === 0 })}</g>`; });
    r.creatures.forEach((c, i) => { const big = { tiny: .5, small: .8, large: 1.5, huge: 2.4 }[c.v.size] ?? (c.v.form === "beast" ? 2 : .8), at = place(people.length + i), base = shot === "wide" || shot === "establishing", s = base ? at.s * big * (people.length ? .9 : 1.5) : people.length ? at.s * Math.min(big, 1.5) * .8 : Math.min(H * .8 / 230, 860 / 290) * (shot === "medium" ? .85 : 1.25), cy = base ? at.y + 462 * at.s : people.length ? H * 1.01 : H * .5 + 105 * s;
      const art = `<g transform="translate(${at.x + (people.length ? 60 : 0)} ${cy}) scale(${s})">${creature(p, c.v, "front")}</g>`; front = big > 1.3 && people.length ? art + front : front + art; });
  }
  if (rim && front && shot !== "detail") { const id = p.id(); p.defs.push(`<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="3.5" result="a"/><feFlood flood-color="${rim}" flood-opacity=".75"/><feComposite in2="a" operator="in" result="b"/><feOffset in="b" dx="-3" dy="-3" result="c"/><feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`); front = `<g filter="url(#${id})">${front}</g>`; }
  const tilt = d.angle === "tilted" ? -7 : 0, cam = (x: string) => tilt ? `<g transform="translate(500 ${H / 2}) rotate(${tilt}) scale(1.2) translate(-500 ${-H / 2})">${x}</g>` : x;
  // ---- Light over everything
  const g = lookById(r.look ?? "").grade; let over = (shot === "establishing" || shot === "wide" ? sc.near : "") + sc.air;
  if (dark && !sc.indoors) over += `<rect width="${W}" height="${H}" fill="#1a1f55" opacity=".13"/>`;
  if (d.mood === "scared" || d.mood === "angry" || dark) over += `<rect width="${W}" height="${H}" fill="${fade(p, [[0, "#0b0820", .5], [.35, "#0b0820", 0], [.75, "#0b0820", 0], [1, "#0b0820", .42]])}"/>`;
  if (d.mood === "happy" || d.time === "sunset") over += glow(p, "#ffe2a0", 160, 40, 560, .3);
  if (g.texture) { const id = p.id(); p.defs.push(`<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${g.texture > .15 ? ".035 .05" : ".7"}" numOctaves="3" seed="${r.seed % 99}"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .32  0 0 0 0 .22  0 0 0 1.6 -.55"/></filter>`); over += `<rect width="${W}" height="${H}" filter="url(#${id})" opacity="${g.texture}"/>`; }
  return { H, body: part === "front" ? cam(front) : part === "back" ? cam(back) + over : cam(back) + cam(front) + over };
}
const HEX: Record<string, string> = { night: "#2f4172", charcoal: "#43424e", cream: "#f2e4cb", red: "#cc3b43", forest: "#3d6e55", mustard: "#e0a432", sky: "#7db4e6", rose: "#e88aa6", plum: "#74488c", rust: "#b45a35", white: "#f6f3f0" };
const colour = (id: string) => HEX[id] ?? "#e0a432";

function sheet(r: Recipe, p: Paint): { body: string; H: number } {
  const W = 1000, H = Math.round(W * r.h / r.w), slot = r.slot ?? "front", who = r.people[0], ground = `<rect width="${W}" height="${H}" fill="${fade(p, [[0, p.g("#f3ebe4")], [1, p.g("#d9cbd3")]])}"/><circle cx="500" cy="${H * .46}" r="${Math.min(W, H) * .42}" fill="${mix(p.g(who ? colour(who.v.accent) : "#e88aa6"), "#ffffff", .62)}" opacity=".7"/>`;
  if (r.creatures[0]) { const s = Math.min(H, W) / 330; return { H, body: `${ground}<ellipse cx="500" cy="${H * .8}" rx="${100 * s}" ry="${12 * s}" fill="#2a1c30" opacity=".22"/><g transform="translate(500 ${H * .8}) scale(${s})">${creature(p, r.creatures[0].v, slot === "side" ? "side" : "front", r.creatures[0].v.part === "enemy")}</g>` }; }
  if (r.object) { const s = Math.min(H, W) / 330; return { H, body: `${ground}<g transform="translate(500 ${H * .5 + (r.object.form === "sword" ? 50 * s : 0)}) scale(${s})">${prop(p, r.object.form, colour(r.object.color), r.object.glow)}</g>` }; }
  if (["front", "side", "back"].includes(slot)) { const s = H * .9 / 548; return { H, body: `${ground}<ellipse cx="500" cy="${H * .945}" rx="${96 * s}" ry="${11 * s}" fill="#2a1c30" opacity=".25"/><g transform="translate(500 ${H * .945 - 466 * s}) scale(${s})">${figure(p, { v: who.v, pose: "stand", mood: (who.v.mood || "calm") as Mood, facing: slot as Facing, drift: r.drift })}</g>` }; }
  const s = Math.min(H * .74 / 130, 5.6); return { H, body: `${ground}<g transform="translate(500 ${H * .52 + 10 * s}) scale(${s})">${figure(p, { v: who.v, pose: "stand", mood: slot as Mood, facing: "front", turn: .3, drift: r.drift })}</g>` };
}

export async function drawRecipe(r: Recipe, part: "all" | "front" | "back" = "all", base?: { mime: string; bytes: Buffer }): Promise<Buffer> {
  const p = painter(lookById(r.look ?? "").grade, r.palette, r.seed), width = Math.min(1000, Math.max(480, r.w)), height = Math.max(16, Math.round(width * r.h / r.w));
  let { body, H } = r.kind === "sheet" ? sheet(r, p) : frame(r, p, part);
  if (r.patch) { const q = painter(lookById(r.look ?? "").grade, r.palette, r.patch.recipe.seed), id = "patch"; q.id = (() => { let n = 0; return () => `e${n++}`; })();
    const { region: a } = r.patch, inner = frame({ ...r.patch.recipe, w: r.w, h: r.h }, q, part); p.defs.push(...q.defs, `<clipPath id="${id}"><rect x="${a.x * 1000}" y="${a.y * H}" width="${a.w * 1000}" height="${a.h * H}"/></clipPath>`);
    if (base) body = `<image href="data:${base.mime};base64,${base.bytes.toString("base64")}" width="1000" height="${H}" preserveAspectRatio="xMidYMid slice"/>`;
    body += `<g clip-path="url(#${id})">${inner.body}</g>`; }
  if (r.rough) { p.defs.push(`<filter id="rough" x="0" y="0" width="100%" height="100%"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope=".5" intercept=".46"/><feFuncG type="linear" slope=".5" intercept=".45"/><feFuncB type="linear" slope=".5" intercept=".48"/></feComponentTransfer></filter>`); body = `<g filter="url(#rough)">${body}</g><path d="M0,${H / 3}H1000M0,${H * 2 / 3}H1000M333,0V${H}M667,0V${H}" stroke="#6d8bff" stroke-width="2" opacity=".4"/>`; }
  // The foreground layer is taller than its frame, so that a figure can rise out of the top.
  const lift = part === "front" ? Math.round(H * LIFT) : 0;
  if (part === "front") body = `<g transform="translate(500 ${H}) scale(1.16) translate(-500 ${-H})">${body}</g>`;
  const view = `0 ${-lift} 1000 ${H + lift}`; H += lift;
  return rasterise(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="1000" height="${H}" preserveAspectRatio="none"><defs>${p.defs.join("")}</defs>${body}</svg>`, width, lift ? Math.round(height * (1 + LIFT)) : height);
}
