"use server";

import { assertCan, ForbiddenError } from "../../server/auth/session";
import { db } from "../../server/db";
import { logActivity } from "../../server/audit";
import type { ActionResult } from "../../lib/action";
import { qrSvg } from "../vehicles/qr";
import { ratingLinkFor } from "./service";
import { emailRatingRequest } from "../../server/email/customer";
import { limit, RATE_LIMITS, tooManyMessage } from "../../server/rate-limit";
import { isUuid, GONE_RESULT } from "../../lib/validation";

export type RatingShare = { url: string; qrSvg: string; whatsappUrl: string | null; submitted: boolean; customer: string; jobNumber: string };

/** India mobile → wa.me number (91XXXXXXXXXX). */
function waNumber(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith("91")) return d;
  return null;
}

/** Completed Jobs → WhatsApp / Rating QR: the visit's rating link, its QR and a WhatsApp message. */
export async function getRatingShare(jobId: string): Promise<ActionResult<RatingShare>> {
  if (!isUuid(jobId)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("completed", "view");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return { ok: false, message: "This visit no longer exists." };
  const link = await ratingLinkFor(ctx.garage.id, jobId);
  if (!link) return { ok: false, message: "This visit isn't ready for a rating yet." };
  const j = link.job;
  if (link.created) {
    await logActivity(db, ctx, { action: "create", entityType: "job_rating", entityId: link.id, summary: `Made the rating link for ${j.jobNumber}` });
  }
  const vehicle = j.reg ? `${[j.make, j.model].filter(Boolean).join(" ")} (${j.reg})` : "vehicle";
  const text = [
    `Hi ${j.customerName.split(/\s+/)[0]},`,
    `Thank you for servicing your ${vehicle} at ${ctx.garage.name}. Job ID ${j.jobNumber}.`,
    `Please rate your experience, it takes a few seconds: ${link.url}`,
  ].join("\n\n");
  const to = waNumber(j.whatsapp) ?? waNumber(j.phone);
  return {
    ok: true,
    data: {
      url: link.url,
      qrSvg: await qrSvg(link.url),
      whatsappUrl: to ? `https://wa.me/${to}?text=${encodeURIComponent(text)}` : null,
      submitted: link.submitted,
      customer: j.customerName,
      jobNumber: j.jobNumber,
    },
  };
}

/** Completed Jobs → Email: send the customer the thank-you with the rating link. */
export async function emailRatingLink(jobId: string): Promise<ActionResult<{ to: string }>> {
  if (!isUuid(jobId)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("completed", "view");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return { ok: false, message: "This visit no longer exists." };
  const link = await ratingLinkFor(ctx.garage.id, jobId);
  if (!link) return { ok: false, message: "This visit isn't ready for a rating yet." };
  const j = link.job;
  if (link.submitted) return { ok: false, message: `${j.customerName} has already rated ${j.jobNumber}.` };
  if (!j.email) return { ok: false, message: `${j.customerName} has no email address. Add one on the customer record, or send the link on WhatsApp.` };
  const gate = await limit(`rating:email:${jobId}`, RATE_LIMITS.ratingEmail);
  if (!gate.allowed) return { ok: false, message: tooManyMessage(gate.retryAfter, "emails for this visit") };
  const sent = await emailRatingRequest(ctx.garage.id, {
    branchId: j.branchId,
    to: j.email,
    customerName: j.customerName,
    vehicle: { make: j.make, model: j.model, registrationNo: j.reg },
    jobNumber: j.jobNumber,
    url: link.url,
  });
  if (!sent.sent) return { ok: false, message: `Not sent: ${sent.reason}` };
  await logActivity(db, ctx, { action: "update", entityType: "job_rating", entityId: link.id, summary: `Emailed the rating link for ${j.jobNumber} to ${j.email}` });
  return { ok: true, data: { to: j.email }, message: `Rating link sent to ${j.email}.` };
}
