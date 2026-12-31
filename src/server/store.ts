import { parseProfile } from "../domain/cast.ts";
import { LOOKS, noLook, type LookChoice } from "../domain/looks.ts";
import { Invalid, type Strip } from "../domain/strip.ts";
import { noSeries, type Card, type Chapter, type Link, type Project, type Reference, type Release, type Series, type Take } from "../domain/types.ts";
import { all, one, run } from "./db.ts";
import { found, ids, text } from "./input.ts";

// Reading a project back out of the database, in one place.
export const now = () => Date.now();
export type ProjectRow = Omit<Project, "allowed" | "series" | "look"> & { allowed: string; series: string; look: string };
export const toProject = (x: ProjectRow): Project => ({ ...x, allowed: JSON.parse(x.allowed), series: { ...noSeries, ...JSON.parse(x.series) }, look: { ...noLook, ...JSON.parse(x.look) } });
export const project = (p: string) => toProject(found(one<ProjectRow>("SELECT * FROM projects WHERE id=?", p)));
export const touch = (p: string) => run("UPDATE projects SET updatedAt=? WHERE id=?", now(), p);

export type CardRow = Omit<Card, "needsReview" | "secret" | "profile"> & { needsReview: number; secret: number; profile: string };
export const CARD = "id,projectId,kind,title,body,status,sort,rev,needsReview,source,updatedAt,secret,profile";
export const toCard = (r: CardRow): Card => ({ ...r, needsReview: !!r.needsReview, secret: !!r.secret, profile: parseProfile(r.kind, JSON.parse(r.profile)) });
export const cards = (p: string) => all<CardRow>(`SELECT ${CARD} FROM cards WHERE projectId=? AND deletedAt IS NULL ORDER BY sort`, p).map(toCard);
export const card = (p: string, id: string) => toCard(found(one<CardRow>(`SELECT ${CARD} FROM cards WHERE id=? AND projectId=?`, id, p)));
export const links = (p: string) => all<Link>("SELECT id,fromId,toId,label FROM links WHERE projectId=?", p);
export const REF = "id,cardId,assetId,role,label,status,replacesId,createdAt,slot,note";
export const refs = (p: string) => all<Reference>(`SELECT ${REF} FROM refs WHERE projectId=? ORDER BY createdAt`, p);

export type ChapterRow = Chapter & { doc: string };
export const CHAPTER = "id,projectId,title,sort,rev,updatedAt";
export const chapter = (p: string, id: string) => found(one<ChapterRow>(`SELECT ${CHAPTER},doc FROM chapters WHERE id=? AND projectId=? AND deletedAt IS NULL`, id, p));
export const chapters = (p: string) => all<Chapter>(`SELECT ${CHAPTER} FROM chapters WHERE projectId=? AND deletedAt IS NULL ORDER BY sort`, p);
export const stripOf = (p: string, id: string): Strip => JSON.parse(chapter(p, id).doc);

export type TakeRow = Omit<Take, "rough" | "review" | "direction"> & { rough: number; review: string | null; direction: string | null };
export const TAKE = "id,panelId,jobId,assetId,tone,source,rough,status,createdAt,review,direction,note";
const maybe = (v: string | null) => v ? JSON.parse(v) : null;
export const toTake = (t: TakeRow): Take => ({ ...t, rough: !!t.rough, review: maybe(t.review), direction: maybe(t.direction) });
export const releases = (p: string) => all<Release>("SELECT r.id,r.chapterId,r.title,r.note,r.at,r.endedAt,r.chapterRev FROM releases r JOIN chapters c ON c.id=r.chapterId WHERE r.projectId=? AND c.deletedAt IS NULL ORDER BY r.at", p);

export function readSeries(p: string, value: unknown, old: Series): Series {
  const v = (value ?? {}) as Partial<Series>, cover = v.coverAssetId === undefined ? old.coverAssetId : v.coverAssetId;
  if (cover && !one("SELECT 1 FROM assets WHERE id=? AND projectId=?", cover, p)) throw new Invalid("That cover isn’t part of the project.");
  return { logline: text(v.logline ?? old.logline, 400), genre: text(v.genre ?? old.genre, 80), audience: text(v.audience ?? old.audience, 80), coverAssetId: cover };
}
export function readLook(value: unknown, old: LookChoice): LookChoice {
  const v = (value ?? {}) as Partial<LookChoice>, id = v.id === undefined ? old.id : v.id;
  if (id !== null && !LOOKS.some(l => l.id === id)) throw new Invalid("That look isn’t available.");
  const palette = v.palette === undefined ? old.palette : ids(v.palette, 8);
  if (palette.some(c => !/^#[0-9a-f]{6}$/i.test(c))) throw new Invalid("Bad colour.");
  return { id, palette, note: text(v.note ?? old.note, 1000) };
}
