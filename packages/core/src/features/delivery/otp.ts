import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/*
 * Gate pass secrets. The scan token printed as a QR is 32 random bytes (base64url). The OTP is
 * 6 random digits, shown once to the desk when the pass is issued and handed to the receiver
 * (no SMS). Only an HMAC-SHA256 of it is stored, keyed with
 * the app secret and bound to the gate pass id, so a database read never yields the code and
 * a hash can't be replayed against another pass.
 */

export function newScanToken(): string {
  return randomBytes(32).toString("base64url");
}

export function newOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function otpKey(): string {
  const key = process.env.BETTER_AUTH_SECRET;
  if (!key || key.length < 32) throw new Error("BETTER_AUTH_SECRET is not set; gate pass OTPs can't be hashed.");
  return key;
}

export function hashOtp(gatePassId: string, otp: string): string {
  return createHmac("sha256", otpKey()).update(`gate-pass-otp:${gatePassId}:${otp}`, "utf8").digest("hex");
}

/** Constant-time comparison of an entered OTP with the stored hash. */
export function otpMatches(gatePassId: string, otp: string, storedHash: string): boolean {
  if (!/^\d{6}$/.test(otp)) return false;
  const a = Buffer.from(hashOtp(gatePassId, otp), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Path the printed QR opens: the gate view looks the pass up from the token. */
export function gateScanPath(scanToken: string): string {
  return `/delivery/gate?token=${encodeURIComponent(scanToken)}`;
}
