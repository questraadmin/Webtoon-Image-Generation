export class ApiError extends Error {
  status: number; code?: string;
  constructor(status: number, message: string, code?: string) { super(message); this.status = status; this.code = code; }
}
export async function api<T>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api" + path, { method, headers: body === undefined || body instanceof Blob ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError(0, "Manga Studio isn’t responding. Check that it is still running on this computer."); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? "That didn’t work.", data.code);
  return data;
}
export async function upload<T>(projectId: string, file: File): Promise<T> {
  const response = await fetch(`/api/projects/${projectId}/assets`, { method: "POST", body: file, headers: { "x-file-name": encodeURIComponent(file.name) } })
    .catch(() => { throw new ApiError(0, "Manga Studio isn’t responding."); });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, `${file.name}: ${data.error ?? "could not be added"}`);
  return data;
}
export async function sendPicture(path: string, file: File) {
  const response = await fetch("/api" + path, { method: "POST", body: file });
  if (!response.ok) throw new ApiError(response.status, (await response.json().catch(() => ({}))).error ?? "The picture could not be added.");
}
export const assetUrl = (id: string) => (globalThis as Host).__studioAsset?.(id) ?? `/api/assets/${id}`;
export function ago(at: number) {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  if (m < 43200) return `${Math.floor(m / 1440)} d ago`;
  return new Date(at).toLocaleDateString();
}
export const when = (at: number) => new Date(at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** Hosted pages can't start a download themselves, so a host may supply its own way to save and to show pictures. */
type Host = typeof globalThis & { __studioSave?: (data: Blob, name: string) => Promise<void>; __studioAsset?: (id: string) => string };
export async function saveFile(data: Blob, name: string) {
  const host = (globalThis as Host).__studioSave;
  if (host) return host(data, name);
  const a = document.createElement("a"), url = URL.createObjectURL(data);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
