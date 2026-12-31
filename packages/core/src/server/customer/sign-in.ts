import "server-only";
import * as Sentry from "@sentry/nextjs";
import { customerGoogleClientId } from "../../env";
import { ApiError } from "../api/handler";
import { db } from "../db";
import { emailAvailable, sendEmail } from "../email/send";
import { signInCodeEmail } from "../email/templates";
import { log } from "../observability/logger";
import { limit, RATE_LIMITS, tooManyMessage, type LimitResult } from "../rate-limit";
import { startSession } from "./auth";
import { checkCode, CODE_MINUTES, dropCode, dropExpired, emailHash, issueCode } from "./codes";
import { checkGoogleToken, useGoogleToken } from "./google";
import { accountForEmail, accountForGoogle } from "./identity";
import { limitByVisitor } from "./visitor";

/*
 * The two ways in, with their limits: an emailed code (codes.ts) and Google (google.ts). Both end in the
 * account of the verified email (identity.ts). For codes the IP address is checked first and the first
 * refusal stops, so one address can't use up a stranger's daily codes, or everyone's, once it is blocked.
 */

/** Codes sent in a day, of customerCodeSendDay, at which CarVolf is warned. */
const WARN_AT = 60;

function stopIfLimited(r: LimitResult, message: (retryAfter: number) => string) {
  if (!r.allowed) throw new ApiError(429, "rate_limited", message(r.retryAfter), undefined, { "retry-after": String(r.retryAfter) });
}
const tooManyCodes = (s: number) => tooManyMessage(s, "codes");
const tooManyTries = (s: number) => tooManyMessage(s, "tries");

const unavailable = () => new ApiError(503, "email_unavailable", "We can't send codes right now. Try again later.");

/** Everyone's codes together, so sign-ins can't use up the email service's daily allowance unnoticed. */
async function countTowardsTotal(): Promise<void> {
  const rule = RATE_LIMITS.customerCodeSendDay;
  const r = await limit("customer-code-send-day:total", rule);
  if (r.allowed && r.remaining === rule.max - WARN_AT) {
    log.warn("customer_codes.near_daily_total", { sent: WARN_AT, max: rule.max });
    Sentry.captureMessage(`Customer sign-in codes: ${WARN_AT} of ${rule.max} sent today`, "warning");
  }
  if (!r.allowed) log.error("customer_codes.daily_total_reached", { max: rule.max });
  stopIfLimited(r, () => "We can't send any more codes today. Sign in with Google, or try again tomorrow.");
}

/** Sends a code to this address. The answer never says whether the address has an account. */
export async function requestCode(email: string, headers: Headers): Promise<void> {
  // Before anything is counted or created.
  if (!emailAvailable()) {
    log.error("customer_codes.email_not_set_up");
    throw unavailable();
  }
  stopIfLimited(await limitByVisitor("customer-code-send", RATE_LIMITS.customerCodeSendIp, headers), tooManyCodes);
  stopIfLimited(await limitByVisitor("customer-code-send-day", RATE_LIMITS.customerCodeSendIpDay, headers), tooManyCodes);
  const address = emailHash(email);
  stopIfLimited(await limit(`customer-code-send:email:${address}`, RATE_LIMITS.customerCodeSendEmail), tooManyCodes);
  stopIfLimited(await limit(`customer-code-send-day:email:${address}`, RATE_LIMITS.customerCodeSendEmailDay), tooManyCodes);
  await countTowardsTotal();
  const code = await issueCode(email);
  const sent = await sendEmail({ ...signInCodeEmail({ code, minutes: CODE_MINUTES }), to: email, fromName: "CarVolf", tag: "customer_code", unnamed: true });
  if (sent.sent) return;
  await dropCode(email);
  throw unavailable();
}

/** Signs in with an emailed code, making the account the first time. */
export async function verifyCode(email: string, code: string, headers: Headers) {
  stopIfLimited(await limitByVisitor("customer-code-check", RATE_LIMITS.customerCodeCheckIp, headers), tooManyTries);
  stopIfLimited(await limit(`customer-code-check:email:${emailHash(email)}`, RATE_LIMITS.customerCodeCheckEmail), tooManyTries);
  // One message for wrong, used, expired and locked, so it doesn't help anyone guess.
  if (!(await checkCode(email, code))) throw new ApiError(422, "invalid_code", "That code is wrong or has expired. Check it, or ask for a new one.");
  return startSession(await accountForEmail(db, email), headers);
}

/** Signs in with a Google ID token, making the account the first time. */
export async function signInWithGoogle(idToken: string, headers: Headers) {
  const down = () => new ApiError(503, "google_unavailable", "Google sign-in isn't available right now. Use your email instead.");
  const clientId = customerGoogleClientId();
  if (!clientId) {
    log.error("customer_google.not_set_up", { missing: "CUSTOMER_GOOGLE_CLIENT_ID" });
    throw down();
  }
  stopIfLimited(await limitByVisitor("customer-google", RATE_LIMITS.customerGoogleIp, headers), tooManyTries);

  // One message whatever was wrong; the log says which check failed.
  const refuse = (reason: string) => {
    log.warn("customer_google.refused", { reason });
    return new ApiError(422, "invalid_google_token", "Google sign-in did not work. Try again, or use your email.");
  };
  const checked = await checkGoogleToken(idToken, clientId);
  if (!checked.ok) {
    if (!checked.unreachable) throw refuse(checked.reason);
    log.error("customer_google.keys_unreachable", { reason: checked.reason });
    throw down();
  }
  await dropExpired();
  const accountId = await db.transaction(async (tx) => ((await useGoogleToken(tx, idToken, checked.expiresAt)) ? accountForGoogle(tx, checked.identity) : null));
  if (!accountId) throw refuse("used_before");
  return startSession(accountId, headers);
}
