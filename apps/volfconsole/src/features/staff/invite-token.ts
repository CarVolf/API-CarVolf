import { createHash, randomBytes } from "node:crypto";

/**
 * One-time set-password links for staff (no email provider yet, so the admin shares the
 * link over WhatsApp). Only the SHA-256 of the token is stored, in Better Auth's
 * verification table, so a database read never yields a usable link.
 */

export const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

export const inviteIdentifier = (userId: string) => `staff-invite:${userId}`;

export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function setPasswordUrl(origin: string, token: string, userId: string): string {
  const url = new URL("/set-password", origin);
  url.searchParams.set("token", token);
  url.searchParams.set("uid", userId);
  return url.toString();
}
