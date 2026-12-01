import { randomBytes } from "node:crypto";

/** Random token behind the windscreen sticker: 16 bytes, base64url (22 characters). */
export function newQrToken(): string {
  return randomBytes(16).toString("base64url");
}

/** Cheap shape check before touching the database on the public page. */
export function isQrToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value);
}
