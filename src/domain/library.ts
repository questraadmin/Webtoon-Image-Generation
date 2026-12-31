// The Visual Reference Library. The founder and GPT decide what goes in it; this
// file only decides how an entry is described, cleared and found again.

export const CATEGORIES = [
  ["style", "Artistic style", "Line, colour and finish"], ["character", "Character", "Design, build and silhouette"], ["camera", "Camera and lens", "Angle, height and focal length"],
  ["composition", "Composition", "Where things sit in the frame"], ["pose", "Pose and movement", "Gesture, weight and balance"], ["combat", "Combat choreography", "Exchanges, impact and staging"],
  ["expression", "Facial expression", "Eyes, brows and mouth"], ["light", "Environment and lighting", "Places, weather and light"], ["material", "Material and texture", "Cloth, metal, water, skin"], ["sequence", "Storytelling and sequence", "Pacing and what happens between pictures"],
] as const;
export type Category = typeof CATEGORIES[number][0];
export const categoryName = (id: string) => CATEGORIES.find(c => c[0] === id)?.[1] ?? "Other";
/** Only cleared entries can ever be suggested or used. */
export const PERMISSIONS = [
  ["unknown", "Not checked yet", false], ["own", "Made by us", true], ["commissioned", "Commissioned, rights agreed", true], ["public", "Public domain or CC0", true], ["attribution", "Free with credit", true], ["licensed", "Licensed", true], ["study", "Private study only", false],
] as const;
export type Permission = typeof PERMISSIONS[number][0];
export const cleared = (p: Permission) => PERMISSIONS.find(x => x[0] === p)![2];
export type LibraryEntry = {
  id: string; category: Category; title: string; notes: string; tags: string[];
  /** What the director may use it for, in plain words. */
  purpose: string;
  source: string; credit: string; permission: Permission; sample: boolean; hasPicture: boolean; width: number; height: number; createdAt: number; updatedAt: number;
};
const words = (t: string) => new Set(t.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []);
/** Simple word matching. A real retriever can replace this without anything else changing. */
export function rank(entries: LibraryEntry[], text: string, prefer: Category[], limit: number) {
  const asked = words(text);
  return entries.filter(e => cleared(e.permission)).map(e => {
    const tags = e.tags.filter(t => [...words(t)].some(w => asked.has(w))), title = [...words(e.title)].filter(w => asked.has(w)), purpose = [...words(e.purpose)].filter(w => asked.has(w) && w.length > 3);
    return { entry: e, score: tags.length * 3 + title.length * 2 + purpose.length + (prefer.includes(e.category) ? 2 : 0), why: tags.length ? `Tagged ${tags.slice(0, 2).join(" and ")}` : prefer.includes(e.category) ? `Helps with ${categoryName(e.category).toLowerCase()}` : "Mentions the same things" };
  }).filter(x => x.score >= 3).sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title)).slice(0, limit);
}
