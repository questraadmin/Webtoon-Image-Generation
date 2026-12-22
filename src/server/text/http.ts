import { ProviderRefused } from "../providers/types.ts";

/** Fixed hosts. Tests may point at this computer; nothing may point anywhere else. */
export function baseUrl(name: string, fixed: string) {
  const value = process.env[name];
  if (!value) return fixed;
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error(`${name} may only point to this computer.`);
  return value.replace(/\/$/, "");
}
type Json = Record<string, unknown>;
export async function request(service: string, url: string, key: string, body: unknown, signal: AbortSignal): Promise<Json> {
  // No redirects: a key must never follow one to another host.
  const response = await fetch(url, { method: body ? "POST" : "GET", redirect: "error", signal, headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (response.ok) return await response.json() as Json;
  await response.body?.cancel().catch(() => {});
  // The service's own error text is not repeated: it can echo the prompt or part of a key.
  const why: Record<number, [string, string]> = { 400: ["bad-request", `${service} didn’t accept the request. The model may not support a setting this app uses.`], 401: ["bad-key", `${service} didn’t accept the key.`],
    402: ["no-credit", `The ${service} account has no credit.`], 403: ["no-access", `This ${service} account can’t use that model.`], 404: ["no-model", `${service} doesn’t offer that model to this account.`],
    413: ["too-long", "The request was too long."], 422: ["bad-request", `${service} didn’t accept the request.`], 429: ["busy", `${service} is limiting requests, or a spending limit there was reached. Wait a moment before trying again.`] };
  const known = why[response.status];
  if (known) throw new ProviderRefused(...known);
  // A server error may arrive after the work was done, so its cost stays on hold.
  throw new Error(`${service} had a problem (${response.status}).`);
}
export const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
