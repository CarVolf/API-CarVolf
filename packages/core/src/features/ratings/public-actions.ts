"use server";

import { limit, limitByIp, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { ratingSchema, type RatingInput } from "./schemas";
import { saveRating } from "./service";

/**
 * Public: the customer rates a visit from the link the garage shared. No login; the token is the
 * key and the last 4 digits of their mobile confirm it's them. Rate limited per IP and per link.
 */
export async function submitRating(token: string, input: RatingInput): Promise<ActionResult> {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,40}$/.test(token)) return { ok: false, message: "This rating link isn't valid." };
  const byIp = await limitByIp("rating", RATE_LIMITS.ratingIp);
  if (!byIp.allowed) return { ok: false, message: tooManyMessage(byIp.retryAfter, "tries") };
  const parsed = ratingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const byLink = await limit(`rating:token:${token}`, RATE_LIMITS.ratingToken);
  if (!byLink.allowed) return { ok: false, message: tooManyMessage(byLink.retryAfter, "tries") };
  const r = await saveRating(token, parsed.data);
  if (r === "not_found") return { ok: false, message: "This rating link isn't valid." };
  if (r === "already") return { ok: false, message: "This visit has already been rated. Thank you." };
  if (r === "closed") return { ok: false, message: "This rating link has expired. Ask the garage to send a new one." };
  if (r === "wrong_phone") return { ok: false, message: "That doesn't match the mobile number on this visit.", fieldErrors: { phoneLast4: ["That doesn't match the mobile number on this visit."] } };
  return { ok: true, data: undefined, message: "Thank you for your rating." };
}
