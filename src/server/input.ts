import { Invalid } from "../domain/strip.ts";

// Checks shared by every route. Nothing from the browser is used before it passes one.
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export type Body = Record<string, unknown>;
export type Call = { p: string; id: string; sub: string; body: Body; request: Request };
export type Route = [method: string, pattern: string, handler: (call: Call) => unknown];
export const text = (v: unknown, max: number, name = "Text") => {
  if (typeof v !== "string") throw new Invalid(`${name} is missing.`);
  if (v.length > max) throw new Invalid(`${name} is too long. The limit is ${max.toLocaleString("en")} characters.`);
  return v;
};
export const title = (v: unknown) => {
  const value = text(v, 200, "The title").trim();
  if (!value) throw new Invalid("Give it a title.");
  return value;
};
export const oneOf = <T extends string>(v: unknown, values: readonly T[]): T => {
  if (!values.includes(v as T)) throw new Invalid("That option isn’t available.");
  return v as T;
};
export const ids = (v: unknown, max: number) => {
  if (!Array.isArray(v) || v.length > max || v.some(x => typeof x !== "string")) throw new Invalid("Bad list.");
  return v as string[];
};
export function found<T>(row: T | undefined): T {
  if (!row) throw new HttpError(404, "That no longer exists.");
  return row;
}
