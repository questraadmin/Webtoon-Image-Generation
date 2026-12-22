import { createHash, randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Asset } from "../domain/types.ts";
import { all, one, run, runtime } from "./db.ts";
import { inspectImage } from "./images.ts";

type Row = Omit<Asset, "mayShare"> & { mayShare: number };
const COLUMNS = "id,projectId,name,mime,width,height,bytes,source,mayShare,createdAt";
export const toAsset = (row: Row): Asset => ({ ...row, mayShare: !!row.mayShare });
// Files are named by id alone. Nothing the browser sends ever becomes a path.
const path = (id: string) => join(runtime().assets, id);

export async function saveAsset(projectId: string, bytes: Buffer, name: string, source: Asset["source"]): Promise<Asset> {
  const { mime, width, height } = inspectImage(bytes), id = randomUUID();
  await writeFile(path(id), bytes, { flag: "wx", mode: 0o600 });
  try {
    run(`INSERT INTO assets(${COLUMNS},sha256) VALUES(?,?,?,?,?,?,?,?,0,?,?)`, id, projectId, name.slice(0, 200) || "Picture", mime, width, height,
      bytes.length, source, Date.now(), createHash("sha256").update(bytes).digest("hex"));
  } catch (error) { await unlink(path(id)).catch(() => {}); throw error; }
  return toAsset(one<Row>(`SELECT ${COLUMNS} FROM assets WHERE id=?`, id)!);
}
export async function readAsset(id: string, projectId?: string) {
  const asset = one<Row>(`SELECT ${COLUMNS} FROM assets WHERE id=? AND (? IS NULL OR projectId=?)`, id, projectId ?? null, projectId ?? null);
  if (!asset) throw new Error("Picture not found");
  return { asset, bytes: await readFile(path(id)) };
}
export const listAssets = (projectId: string) => all<Row>(`SELECT ${COLUMNS} FROM assets WHERE projectId=? ORDER BY createdAt DESC`, projectId).map(toAsset);
export const deleteFiles = (ids: string[]) => Promise.all(ids.map(id => unlink(path(id)).catch(() => {})));
