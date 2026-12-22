import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
export const randomUUID = () => crypto.randomUUID();
export const randomInt = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const createHash = () => { const h = sha256.create(); return { update(v) { h.update(typeof v === "string" ? utf8ToBytes(v) : new Uint8Array(v)); return this; }, digest: () => bytesToHex(h.digest()) }; };
