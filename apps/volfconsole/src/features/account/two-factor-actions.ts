"use server";

import { headers } from "next/headers";
import QRCode from "qrcode";
import { APIError } from "better-auth/api";
import { auth } from "@/server/auth/auth";
import { getContext } from "@/server/auth/session";
import { limitByUser, RATE_LIMITS, tooManyMessage } from "@/server/rate-limit";
import type { ActionResult } from "@/lib/action";

/*
 * Setting up two-step sign-in for a console account (G11, docs/security/rbac-permission-matrix.md).
 * Open only to a signed-in console account that hasn't set it up yet (ctx.mustSetUpMfa). Better
 * Auth's two-factor plugin does the work; these actions keep the password check, the QR code and
 * the confirmation on the server. The audit trail is written by the auth hooks (auth.ts).
 */

export type MfaSetup = {
  /** The authenticator QR code, as SVG markup made here from the otpauth URI. */
  qrSvg: string;
  /** The same secret for typing in by hand, in groups of four. */
  manualKey: string;
  backupCodes: string[];
};

const NOT_YOURS = "Two-step sign-in is already set up for this account, or your session ended. Sign in again.";

async function setUpContext() {
  const ctx = await getContext();
  return ctx?.mustSetUpMfa ? ctx : null;
}

/** Step 1: the password again (so an unattended browser can't do this), then a new secret. */
export async function startMfaSetup(password: string): Promise<ActionResult<MfaSetup>> {
  const ctx = await setUpContext();
  if (!ctx) return { ok: false, message: NOT_YOURS };
  if (!password) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { password: ["Enter your password."] } };
  const limited = await limitByUser("mfa-setup", ctx.user.id, RATE_LIMITS.changePasswordUser);
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "attempts") };
  try {
    const r = await auth.api.enableTwoFactor({ body: { password }, headers: await headers() });
    if (r.method !== "totp") return { ok: false, message: "Couldn't start set-up. Reload the page and try again." };
    const secret = new URL(r.totpURI).searchParams.get("secret") ?? "";
    const qrSvg = await QRCode.toString(r.totpURI, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
    return { ok: true, data: { qrSvg, manualKey: secret.replace(/(.{4})/g, "$1 ").trim(), backupCodes: r.backupCodes } };
  } catch (err) {
    if (err instanceof APIError && (err.status === "BAD_REQUEST" || err.status === "UNAUTHORIZED")) {
      return { ok: false, message: "Check the highlighted fields.", fieldErrors: { password: ["That password isn't right."] } };
    }
    throw err;
  }
}

/** Step 2: the first code from the authenticator turns two-step sign-in on and renews the session. */
export async function confirmMfaSetup(code: string): Promise<ActionResult> {
  const ctx = await setUpContext();
  if (!ctx) return { ok: false, message: NOT_YOURS };
  const digits = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return { ok: false, message: "Check the highlighted fields.", fieldErrors: { code: ["Enter the 6-digit code from your authenticator app."] } };
  try {
    await auth.api.verifyTOTP({ body: { code: digits }, headers: await headers() });
    return { ok: true, data: undefined };
  } catch (err) {
    if (err instanceof APIError) {
      const locked = err.status === "TOO_MANY_REQUESTS" || /lock/i.test(err.message);
      return {
        ok: false,
        message: "Check the highlighted fields.",
        fieldErrors: { code: [locked ? "Too many wrong codes. Wait 15 minutes, then try again." : "That code didn't match. Codes change every 30 seconds; enter the one showing now."] },
      };
    }
    throw err;
  }
}
