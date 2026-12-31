import type { CardKind } from "./types.ts";

// What makes a character, creature, place or object recognisable from picture to
// picture. Plain words and choices, so any image service can be told the same thing.

export type Profile = { values: Record<string, string>; locked: string[] };
export const noProfile: Profile = { values: {}, locked: [] };
export type Option = { id: string; name: string; color?: string };
export type Field = { id: string; name: string; type: "tiles" | "swatch" | "chips" | "text" | "many"; options?: Option[]; hint?: string };
export type Group = { id: string; name: string; more?: boolean; fields: Field[] };

const list = (text: string): Option[] => text.split("|").map(x => { const [id, name, color] = x.split(":"); return { id, name: name || id[0].toUpperCase() + id.slice(1), color }; });
const HAIR = list("black:Black:#262230|brown:Brown:#6b452f|chestnut:Chestnut:#a05a34|red:Red:#d8492f|blonde:Blonde:#f1cb74|silver:Silver:#c9cede|white:White:#f3f0ec|pink:Pink:#f590b6|blue:Blue:#4a7be0|violet:Violet:#8a63d8|teal:Teal:#33a89a");
const SKIN = list("porcelain:Porcelain:#fde3d3|peach:Peach:#f9cfb2|honey:Honey:#e6aa7c|tan:Tan:#c98556|brown:Brown:#98603c|deep:Deep:#643d2a");
const EYES = list("brown:Brown:#8a4b2a|hazel:Hazel:#b58a34|green:Green:#3f9d62|blue:Blue:#3f8ae0|grey:Grey:#7b8aa0|violet:Violet:#8b5fe0|red:Red:#d8403f|gold:Gold:#eeb02f");
const CLOTH = list("night:Night blue:#2f4172|charcoal:Charcoal:#43424e|cream:Cream:#f2e4cb|red:Red:#cc3b43|forest:Forest:#3d6e55|mustard:Mustard:#e0a432|sky:Sky:#7db4e6|rose:Rose:#e88aa6|plum:Plum:#74488c|rust:Rust:#b45a35|white:White:#f6f3f0");

export const CHARACTER: Group[] = [
  { id: "basics", name: "Basics", fields: [
    { id: "part", name: "Part in the story", type: "chips", options: list("lead|friend|rival|enemy|mentor|family") },
    { id: "age", name: "Age", type: "chips", options: list("child|teen|young:Young adult|adult|older") },
    { id: "shape", name: "Reads as", type: "chips", options: list("woman|man|neither") },
    { id: "build", name: "Build", type: "chips", options: list("slim|average|broad") }] },
  { id: "hair", name: "Hair", fields: [
    { id: "hair", name: "Style", type: "tiles", options: list("bob:Messy bob|long:Long, straight|short:Short|spiky:Spiky|ponytail:Ponytail|bun:Bun|curly:Curly|buzz:Buzz cut") },
    { id: "hairColor", name: "Colour", type: "swatch", options: HAIR },
    { id: "fringe", name: "Fringe", type: "chips", options: list("none|straight|side:To the side|eye:Over one eye") }] },
  { id: "face", name: "Face", fields: [
    { id: "eyes", name: "Eyes", type: "swatch", options: EYES }, { id: "skin", name: "Skin", type: "swatch", options: SKIN },
    { id: "mark", name: "Something you notice", type: "chips", options: list("none|freckles|scar|glasses|mole:Beauty mark") }] },
  { id: "clothes", name: "Clothes", fields: [
    { id: "outfit", name: "Outfit", type: "tiles", options: list("coat:Long coat|hoodie|uniform:School uniform|dress|apron|robe|armour|suit") },
    { id: "cloth", name: "Main colour", type: "swatch", options: CLOTH }, { id: "accent", name: "Second colour", type: "swatch", options: CLOTH }] },
  { id: "extras", name: "Extras", more: true, fields: [
    { id: "extras", name: "Always with them", type: "many", options: list("scarf|hat|headphones|gloves|satchel|earrings|cape") },
    { id: "holds", name: "Often holding", type: "chips", options: list("nothing|sword|lantern|book|key|jar|radio|letter") }] },
  { id: "personality", name: "Personality", more: true, fields: [
    { id: "mood", name: "Usual expression", type: "chips", options: list("calm|happy|guilty|angry|scared|sad|determined") },
    { id: "wants", name: "Wants", type: "text", hint: "What they’re after" }, { id: "fears", name: "Fears", type: "text", hint: "What they’d rather nobody knew" },
    { id: "voice", name: "How they talk", type: "text", hint: "Short, dry, never finishes a sentence" }] },
];
export const CREATURE: Group[] = [{ id: "basics", name: "Basics", fields: [
  { id: "part", name: "Part in the story", type: "chips", options: list("pet|wild:Wild creature|enemy|spirit") },
  { id: "form", name: "Kind", type: "tiles", options: list("cat|fox|dog|bird|dragon:Little dragon|slime|ghost|beast") },
  { id: "color", name: "Colour", type: "swatch", options: HAIR }, { id: "eyes", name: "Eyes", type: "swatch", options: EYES },
  { id: "size", name: "Size", type: "chips", options: list("tiny|small|large|huge") }] }];
export const PLACE: Group[] = [{ id: "basics", name: "Basics", fields: [
  { id: "setting", name: "Setting", type: "tiles", options: list("rooftops|street:Lantern street|room:Workshop|bakery|school:Classroom|forest|harbour|mountains|shrine|station:Space station") },
  { id: "time", name: "Usual light", type: "chips", options: list("morning|day|sunset|night") },
  { id: "weather", name: "Weather", type: "chips", options: list("clear|rain|snow|mist") }] }];
export const OBJECT: Group[] = [{ id: "basics", name: "Basics", fields: [
  { id: "form", name: "Kind", type: "tiles", options: list("sword|lantern|book|key|jar|radio|letter|clock") },
  { id: "color", name: "Colour", type: "swatch", options: CLOTH }, { id: "glow", name: "Glow", type: "chips", options: list("none|soft|strong") }] }];

export const CAST_KINDS = ["character", "creature", "place", "object"] as const;
export type CastKind = typeof CAST_KINDS[number];
export const isCast = (kind: CardKind): kind is CastKind => (CAST_KINDS as readonly string[]).includes(kind);
export const GROUPS: Record<CastKind, Group[]> = { character: CHARACTER, creature: CREATURE, place: PLACE, object: OBJECT };

/** The pictures that together keep something looking the same. */
export type Slot = { id: string; name: string; role: "sheet" | "expression" | "environment" | "portrait" | "outfit" };
const faces: Slot[] = ["happy", "angry", "scared", "sad", "surprised", "determined"].map(id => ({ id, name: id[0].toUpperCase() + id.slice(1), role: "expression" }));
export const SLOTS: Record<CastKind, { main: Slot[]; more: Slot[]; moreName: string }> = {
  character: { main: [{ id: "front", name: "Front", role: "sheet" }, { id: "side", name: "Side", role: "sheet" }, { id: "back", name: "Back", role: "sheet" }], more: faces, moreName: "Faces" },
  creature: { main: [{ id: "front", name: "Front", role: "sheet" }, { id: "side", name: "Side", role: "sheet" }], more: [], moreName: "" },
  place: { main: [{ id: "view", name: "The place", role: "environment" }], more: [{ id: "morning", name: "Morning", role: "environment" }, { id: "sunset", name: "Sunset", role: "environment" }, { id: "night", name: "Night", role: "environment" }, { id: "rain", name: "In the rain", role: "environment" }], moreName: "Other light" },
  object: { main: [{ id: "front", name: "The object", role: "sheet" }], more: [], moreName: "" },
};
export const slotTarget = (cardId: string, slot: string) => `card:${cardId}:${slot}`;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const WORDS: [string, string, RegExp][] = [
  ["age", "child", /\b(child|kid|little (girl|boy)|\d(?!\d)[- ]year[- ]old)\b/i], ["age", "teen", /\b(teen\w*|school(girl|boy)|student|apprentice|1[2-9])\b/i], ["age", "older", /\b(old|elderly|grandmother|grandfather|grandma|grandpa|aged|retired)\b/i], ["age", "adult", /\b(inspector|captain|doctor|professor|mother|father|adult|[34]\d)\b/i],
  ["shape", "woman", /\b(she|her|girl|woman|mother|sister|grandmother|queen|princess|daughter|witch)\b/i], ["shape", "man", /\b(he|his|him|boy|man|father|brother|grandfather|king|prince|son)\b/i],
  ["hair", "long", /\blong\b[^.]{0,20}\bhair\b/i], ["hair", "short", /\bshort\b[^.]{0,20}\bhair\b/i], ["hair", "curly", /\bcurl(y|s)\b/i], ["hair", "ponytail", /\bponytail\b/i], ["hair", "bun", /\bbun\b/i], ["hair", "spiky", /\bspiky\b/i], ["hair", "bob", /\bbob\b/i], ["hair", "buzz", /\b(buzz|shaved)\b/i],
  ["outfit", "apron", /\b(baker|cook|chef|apron|florist|barista)\b/i], ["outfit", "armour", /\b(knight|armou?r|soldier|warrior|guard)\b/i], ["outfit", "uniform", /\b(student|school\w*|uniform|cadet)\b/i], ["outfit", "robe", /\b(monk|priest\w*|wizard|witch|robe|shrine|mage)\b/i], ["outfit", "suit", /\b(inspector|detective|suit|agent|butler|collector)\b/i], ["outfit", "hoodie", /\b(hoodie|hacker|skater|courier|mechanic)\b/i], ["outfit", "coat", /\b(coat|thief|burglar|traveller|captain|pilot)\b/i], ["outfit", "dress", /\b(dress|gown|princess|singer)\b/i],
  ["mark", "scar", /\bscar\b/i], ["mark", "glasses", /\b(glasses|spectacles)\b/i], ["mark", "freckles", /\bfreckle/i],
  ["part", "enemy", /\b(villain|enemy|antagonist|hunts?|wants? to stop)\b/i], ["part", "rival", /\brival\b/i], ["part", "mentor", /\b(mentor|teacher|master)\b/i],
];
const nearest = (body: string, options: Option[], noun: string) => options.find(o => new RegExp(`\\b${o.name.toLowerCase()}\\b[^.]{0,14}\\b${noun}`, "i").test(body))?.id;

/** Fill in what the words already say, and pick the rest so that every character starts out different. */
export function guessProfile(kind: CastKind, title: string, body: string): Profile["values"] {
  const said = `${title}. ${body}`, h = hash(title + kind), pick = (o: Option[], n: number) => o[(h >>> n) % o.length].id, out: Record<string, string> = {};
  const word = (options: Option[]) => options.find(o => new RegExp(`\\b${o.id}s?\\b|\\b${o.name.split(/[ ,]/).pop()}s?\\b`, "i").test(said))?.id;
  if (kind === "character") {
    for (const [field, value, test] of WORDS) if (!out[field] && test.test(said)) out[field] = value;
    const shape = out.shape ??= pick(list("woman|man"), 3), hair = CHARACTER[1].fields[0].options!.filter(o => shape === "man" ? !["bun", "ponytail", "long"].includes(o.id) : o.id !== "buzz");
    return { part: "friend", age: "young", build: "slim", hair: pick(hair, 5), hairColor: nearest(said, HAIR, "hair") ?? pick(HAIR, 8), fringe: pick(list("straight|side|eye"), 11), eyes: nearest(said, EYES, "eyes") ?? pick(EYES, 13),
      skin: pick(SKIN, 16), mark: "none", outfit: pick(CHARACTER[3].fields[0].options!.slice(0, 4), 19), cloth: nearest(said, CLOTH, "(coat|dress|hoodie|robe|suit|apron|uniform)") ?? pick(CLOTH, 21), accent: pick(CLOTH, 25), extras: "", holds: word(OBJECT[0].fields[0].options!) ?? "nothing", mood: "calm", ...out };
  }
  if (kind === "creature") return { part: /\b(pet|loyal|companion)\b/i.test(said) ? "pet" : /\b(enemy|monster|hunts?|attacks?)\b/i.test(said) ? "enemy" : "wild", form: word(CREATURE[0].fields[1].options!) ?? pick(CREATURE[0].fields[1].options!, 4), color: nearest(said, HAIR, "") ?? pick(HAIR, 8), eyes: pick(EYES, 12), size: "small" };
  if (kind === "place") return { setting: settingFrom(said) ?? "street", time: timeFrom(said) ?? "day", weather: weatherFrom(said) ?? "clear" };
  return { form: word(OBJECT[0].fields[0].options!) ?? "jar", color: pick(CLOTH, 6), glow: /\bglow|magic|spark/i.test(said) ? "strong" : "soft" };
}
const find = (table: [string, RegExp][]) => (text: string) => table.find(([, test]) => test.test(text))?.[0];
/** Where and when a picture happens: its own words first, then the pictures before it in the scene, then the place it’s linked to. */
export function staging(brief: string, earlier: string[], place?: Record<string, string>) {
  const texts = [brief, ...earlier], from = (read: (t: string) => string | undefined) => { for (const t of texts) { const v = read(t); if (v) return v; } }, setting = from(settingFrom) ?? place?.setting ?? "street", outside = !["room", "bakery", "school", "station"].includes(setting);
  return { setting, time: from(timeFrom) ?? place?.time ?? "day", weather: from(weatherFrom) ?? (outside && place && (place.setting === setting || ["street", "rooftops"].includes(setting) && ["street", "rooftops"].includes(place.setting)) ? place.weather : undefined) ?? "clear" };
}
export const settingFrom = find([["rooftops", /\b(roof\w*|skyline|chimney|tiles)\b/i], ["bakery", /\b(bak(ery|er|ers|ing)|oven|kitchen|bread|caf[eé])\b/i], ["school", /\b(school|class(room)?|desk|homework)\b/i], ["forest", /\b(forest|woods?|trees?|grove|jungle)\b/i],
  ["harbour", /\b(harbou?r|sea|ocean|boats?|dock|beach|ship|lighthouse|island|pier)\b/i], ["shrine", /\b(shrine|temple|gate|torii|altar)\b/i], ["mountains", /\b(mountains?|cliff|valley|hills?|snowfield)\b/i],
  ["station", /\b(space|station|spaceship|orbit|planet|airlock|cockpit)\b/i], ["room", /\b(room|workshop|shop|house|home|bedroom|office|study|library|clocks?|door|desk|attic)\b/i], ["street", /\b(street|alley|market|city|town|road|lane|lanterns?|row|square)\b/i]]);
export const timeFrom = find([["night", /\b(night|midnight|moon\w*|stars|dark(ness)?)\b/i], ["sunset", /\b(sunset|dusk|evening|golden)\b/i], ["morning", /\b(morning|dawn|sunrise)\b/i], ["day", /\b(noon|afternoon|daylight|sunny|bright|by day)\b/i], ["night", /\b(asleep|sleeping)\b/i]]);
export const weatherFrom = find([["rain", /\b(rain\w*|storm\w*|wet|drizzle|downpour)\b/i], ["snow", /\b(snow\w*|blizzard|frost)\b/i], ["mist", /\b(mist\w*|fog\w*|haze|smoke|steam)\b/i], ["clear", /\b(clear|sunny)\b/i]]);

const nameOf = (kind: CastKind, field: string, value: string) => GROUPS[kind].flatMap(g => g.fields).find(f => f.id === field)?.options?.find(o => o.id === value)?.name.toLowerCase() ?? value;
/** One plain paragraph that says what will be drawn. This is also what an image service would be told. */
export function describe(kind: CastKind, v: Record<string, string>): string {
  const n = (f: string) => nameOf(kind, f, v[f] ?? ""), an = (s: string) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;
  if (kind === "creature") return `${an(`${v.size ?? "small"} ${n("color")} ${n("form")}`)} with ${n("eyes")} eyes.`.replace(/^./, c => c.toUpperCase());
  if (kind === "place") return `${n("setting")}, usually ${v.time === "day" ? "by day" : v.time === "night" ? "at night" : `at ${v.time === "morning" ? "first light" : "sunset"}`}, ${{ clear: "in clear weather", rain: "in the rain", snow: "in snow", mist: "in mist" }[v.weather] ?? "in clear weather"}.`.replace(/^./, c => c.toUpperCase());
  if (kind === "object") return `${an(`${n("color")} ${n("form")}`)}${v.glow && v.glow !== "none" ? ` with a ${v.glow} glow` : ""}.`.replace(/^./, c => c.toUpperCase());
  const who = { child: "child", teen: v.shape === "man" ? "teenage boy" : v.shape === "woman" ? "teenage girl" : "teenager", young: `young ${v.shape === "man" ? "man" : v.shape === "woman" ? "woman" : "person"}`, adult: v.shape === "man" ? "man" : v.shape === "woman" ? "woman" : "adult", older: `older ${v.shape === "man" ? "man" : v.shape === "woman" ? "woman" : "person"}` }[v.age] ?? "person";
  const they = v.shape === "man" ? ["He", "has"] : v.shape === "woman" ? ["She", "has"] : ["They", "have"], hair = `${n("hairColor")} hair, ${n("hair")}${v.fringe && v.fringe !== "none" ? ", with a fringe " + { straight: "cut straight", side: "to the side", eye: "over one eye" }[v.fringe] : ""}`;
  const extras = (v.extras ?? "").split(",").filter(Boolean).map(x => nameOf("character", "extras", x));
  return `${an(`${v.build ?? "slim"} ${who}`)}. ${they.join(" ")} ${hair}; ${n("eyes")} eyes${v.mark && v.mark !== "none" ? ` and ${v.mark === "scar" || v.mark === "mole" ? an(n("mark")) : n("mark")}` : ""}. Wears ${an(`${n("cloth")} ${n("outfit")}`)} with ${n("accent")}${extras.length ? `, plus ${extras.join(", ")}` : ""}${v.holds && v.holds !== "nothing" ? `, and carries ${an(n("holds"))}` : ""}.`.replace(/^./, c => c.toUpperCase());
}
export function parseProfile(kind: CardKind, value: unknown): Profile {
  if (!isCast(kind) || !value || typeof value !== "object") return noProfile;
  const { values, locked } = value as { values?: Record<string, unknown>; locked?: unknown }, out: Record<string, string> = {}, fields = GROUPS[kind].flatMap(g => g.fields);
  for (const f of fields) { const v = values?.[f.id]; if (typeof v !== "string") continue;
    if (f.type === "text") out[f.id] = v.slice(0, 500); else if (f.type === "many") out[f.id] = v.split(",").filter(x => f.options!.some(o => o.id === x)).join(","); else if (f.options!.some(o => o.id === v)) out[f.id] = v; }
  return { values: out, locked: Array.isArray(locked) ? fields.map(f => f.id).filter(id => locked.includes(id)) : [] };
}
/** “Or just say it”: plain words turned into choices. Locked choices are left alone and reported. */
export function sayIt(kind: CastKind, profile: Profile, text: string) {
  const values = { ...profile.values }, changed: string[] = [], kept: string[] = [], set = (id: string, v: string, name: string) => { if (values[id] === v) return; if (profile.locked.includes(id)) kept.push(name); else { values[id] = v; changed.push(name); } };
  const ages = ["child", "teen", "young", "adult", "older"], at = ages.indexOf(values.age);
  if (kind === "character" && at >= 0) { if (/\bolder\b/i.test(text)) set("age", ages[Math.min(4, at + 1)], "Age"); if (/\byounger\b/i.test(text)) set("age", ages[Math.max(0, at - 1)], "Age"); }
  for (const f of GROUPS[kind].flatMap(g => g.fields)) for (const o of f.options ?? []) {
    const word = o.name.toLowerCase().split(/[ ,]+/).filter(w => w.length > 2 && !["long", "over", "one", "none", "school"].includes(w)).pop() ?? o.id, near = f.type === "swatch" ? `\\b${o.name.toLowerCase()}\\b[^.]{0,16}\\b${{ hairColor: "hair", eyes: "eyes", skin: "skin", accent: "(trim|accent|scarf)", cloth: "(coat|hoodie|uniform|dress|apron|robe|armour|suit|clothes)", color: "" }[f.id] ?? ""}` : f.id === "hair" ? `\\b${word}\\b(?=.*hair)|\\b(bob|ponytail|bun|curly|spiky|buzz)\\b` : `\\b${word}\\b`;
    if (f.id === "age" || o.id === "none" || o.id === "nothing") continue;
    const hit = text.toLowerCase().match(new RegExp(near)); if (!hit) continue;
    if (f.id === "hair" && !o.name.toLowerCase().includes(hit[0]) ) continue;
    if (f.type === "many") { const has = (values[f.id] ?? "").split(",").filter(Boolean); if (/\b(no|without|remove|lose)\b/i.test(text)) { if (has.includes(o.id)) set(f.id, has.filter(x => x !== o.id).join(","), f.name); } else if (!has.includes(o.id)) set(f.id, [...has, o.id].join(","), f.name); }
    else set(f.id, o.id, f.name);
  }
  return { values, changed: [...new Set(changed)], kept: [...new Set(kept)] };
}
export const colorOf = (field: "hairColor" | "skin" | "eyes" | "cloth", id: string | undefined, fallback: string) => ({ hairColor: HAIR, skin: SKIN, eyes: EYES, cloth: CLOTH }[field].find(o => o.id === id)?.color ?? fallback);
