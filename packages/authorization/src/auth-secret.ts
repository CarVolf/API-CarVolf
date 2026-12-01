import { createHmac } from "node:crypto";
import type { SessionApp } from "./session-policy";

/**
 * The key Better Auth signs and encrypts with, derived per app from BETTER_AUTH_SECRET.
 *
 * Each app's deployment has its own BETTER_AUTH_SECRET, but nothing stops the two from holding
 * the same value. Deriving a key per app guarantees a Garage session cookie never verifies on
 * VolfConsole and the reverse, whatever the environment holds. Server only (node:crypto).
 *
 * Other uses of BETTER_AUTH_SECRET (gate-pass OTP hashes, unsubscribe links) keep the raw value:
 * those links are made in one app and checked in the other.
 */
export function authSecret(baseSecret: string, app: SessionApp): string {
  if (baseSecret.length < 32) throw new Error("BETTER_AUTH_SECRET must be at least 32 characters.");
  return createHmac("sha256", baseSecret).update(`bms-carvolf/better-auth/${app}/v1`, "utf8").digest("base64url");
}
