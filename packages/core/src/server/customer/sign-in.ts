import "server-only";
import { ApiError } from "../api/handler";
import { sendSms, smsAvailable } from "../notify/sms";
import { limit, RATE_LIMITS, tooManyMessage, type LimitResult } from "../rate-limit";
import { signInWithCode } from "./auth";
import { CODE_MINUTES, dropCode, issueCode, phoneHash } from "./codes";
import { limitByVisitor } from "./visitor";

/*
 * Asking for a code and signing in with it: the limits around codes.ts. The address is checked first
 * and the first refusal stops, so one address can't use up a stranger's daily codes once it is blocked.
 */

function stopIfLimited(r: LimitResult, what: string) {
  if (!r.allowed) throw new ApiError(429, "rate_limited", tooManyMessage(r.retryAfter, what), undefined, { "retry-after": String(r.retryAfter) });
}

const unavailable = () => new ApiError(503, "sms_unavailable", "We can't send codes right now. Try again later.");

/** Sends a code to this number. The answer never says whether the number has an account. */
export async function requestCode(phone: string, headers: Headers): Promise<void> {
  // Before anything is counted or created: production has no SMS provider yet.
  if (!smsAvailable()) throw unavailable();
  stopIfLimited(await limitByVisitor("customer-code-send", RATE_LIMITS.customerCodeSendIp, headers), "codes");
  const number = phoneHash(phone);
  stopIfLimited(await limit(`customer-code-send:number:${number}`, RATE_LIMITS.customerCodeSendNumber), "codes");
  stopIfLimited(await limit(`customer-code-send-day:number:${number}`, RATE_LIMITS.customerCodeSendNumberDay), "codes");
  const code = await issueCode(phone);
  const sent = await sendSms(phone, `${code} is your CarVolf code. It works for ${CODE_MINUTES} minutes. Don't share it with anyone.`);
  if (sent.sent) return;
  await dropCode(phone);
  throw unavailable();
}

export async function verifyCode(phone: string, code: string, headers: Headers) {
  stopIfLimited(await limitByVisitor("customer-code-check", RATE_LIMITS.customerCodeCheckIp, headers), "tries");
  stopIfLimited(await limit(`customer-code-check:number:${phoneHash(phone)}`, RATE_LIMITS.customerCodeCheckNumber), "tries");
  const signedIn = await signInWithCode(phone, code, headers);
  // One message for wrong, used, expired and locked, so it doesn't help anyone guess.
  if (!signedIn) throw new ApiError(422, "invalid_code", "That code is wrong or has expired. Check it, or ask for a new one.");
  return signedIn;
}
