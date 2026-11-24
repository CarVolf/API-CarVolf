"use server";

import { db } from "@/server/db";
import { ownerEmail } from "@/server/db/schema";
import { assertPlatform, ForbiddenError, type PlatformContext } from "@/server/auth/session";
import { logPlatformActivity } from "@/server/platform-audit";
import { limitByUser, tooManyMessage } from "@/server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { sendEmail, sendEmailBatch, type Outgoing } from "@/server/email/send";
import { ownerMessageEmail, passwordResetEmail } from "@/server/email/templates";
import { INVITE_TTL_MS } from "@/features/staff/invite-token";
import { unsubscribeUrl } from "@/server/email/unsubscribe";
import { audienceSchema, OWNER_EMAIL_KIND_LABELS, ownerEmailSchema, type OwnerEmailInput, type OwnerEmailValues } from "./schemas";
import { ownerRecipients, ownerResetLink, type OwnerRecipient } from "./service";

/*
 * Owner Emails: a Super Admin writes to Garage Admins (updates, approval notices, offers) or
 * sends password reset links. Each send is recorded with its counts.
 */

async function superAdmin(): Promise<PlatformContext | ActionResult<never>> {
  try {
    return await assertPlatform("garages", { superAdmin: true });
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
}
const refused = (v: PlatformContext | ActionResult<never>): v is ActionResult<never> => "ok" in v;

function messageFor(v: OwnerEmailValues, to: OwnerRecipient) {
  if (v.kind === "password_reset") throw new Error("reset emails are built per person");
  return ownerMessageEmail({
    kind: v.kind,
    name: to.name,
    garageName: to.garageName,
    subject: v.subject!,
    heading: v.heading!,
    message: v.message!,
    cta: v.ctaLabel && v.ctaUrl ? { label: v.ctaLabel, url: v.ctaUrl } : null,
    offerCode: v.offerCode,
    validTill: v.validTill,
    unsubscribeUrl: v.kind === "offer" ? unsubscribeUrl(to.garageId) : null,
  });
}

/** How many Garage Admins the audience reaches. */
export async function countOwnerRecipients(input: { kind: string; audience: unknown }): Promise<ActionResult<{ people: number; garages: number }>> {
  const ctx = await superAdmin();
  if (refused(ctx)) return ctx;
  const a = audienceSchema.safeParse(input.audience);
  if (!a.success) return { ok: true, data: { people: 0, garages: 0 } };
  const list = await ownerRecipients(a.data, { offer: input.kind === "offer" });
  return { ok: true, data: { people: list.length, garages: new Set(list.map((r) => r.garageId)).size } };
}

/** The email as the first recipient (or a sample garage) will see it. */
export async function previewOwnerEmail(input: OwnerEmailInput): Promise<ActionResult<{ subject: string; html: string }>> {
  const ctx = await superAdmin();
  if (refused(ctx)) return ctx;
  const parsed = ownerEmailSchema.safeParse(input);
  const sample: OwnerRecipient = { garageId: "00000000-0000-0000-0000-000000000000", garageName: "Shree Auto Care", garageCode: "CVG001", name: "Rakesh Agarwal", email: "owner@example.in", userId: null };
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Fill the email in to preview it." };
  const v = parsed.data;
  if (v.kind === "password_reset") {
    const m = passwordResetEmail({ name: sample.name, url: "https://garage.carvolf.com/set-password?token=…", validForMs: INVITE_TTL_MS, requestedBy: "CarVolf" });
    return { ok: true, data: { subject: m.subject, html: m.html } };
  }
  const m = messageFor(v, sample);
  return { ok: true, data: { subject: m.subject, html: m.html } };
}

export async function sendOwnerEmail(input: OwnerEmailInput): Promise<ActionResult<{ sent: number; failed: number }>> {
  const ctx = await superAdmin();
  if (refused(ctx)) return ctx;
  const limited = await limitByUser("owner-email", ctx.user.id, { max: 20, windowSec: 60 * 60 });
  if (!limited.allowed) return { ok: false, message: tooManyMessage(limited.retryAfter, "owner emails") };
  const parsed = ownerEmailSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const people = await ownerRecipients(v.audience, { offer: v.kind === "offer" });
  if (!people.length) return { ok: false, message: "No Garage Admins with an email match. Change who it goes to." };

  let sent = 0;
  let failed = 0;
  if (v.kind === "password_reset") {
    if (people.length > 50) return { ok: false, message: "Send reset links to 50 people or fewer at a time." };
    for (const p of people) {
      if (!p.userId) {
        failed++;
        continue;
      }
      const url = await ownerResetLink(p.userId);
      const m = passwordResetEmail({ name: p.name, url, validForMs: INVITE_TTL_MS, requestedBy: "CarVolf" });
      if ((await sendEmail({ ...m, to: p.email, tag: "owner_password_reset" })).sent) sent++;
      else failed++;
    }
  } else {
    const msgs: Outgoing[] = people.map((p) => ({ ...messageFor(v, p), to: p.email, tag: `owner_${v.kind}` }));
    ({ sent, failed } = await sendEmailBatch(msgs));
  }

  const subject = v.kind === "password_reset" ? "Reset your CarVolf Garage password" : v.subject!;
  await db.transaction(async (tx) => {
    await tx.insert(ownerEmail).values({ kind: v.kind, subject, audience: v.audience, recipients: people.length, sent, failed, sentBy: ctx.user.id });
    await logPlatformActivity(tx, ctx, null, {
      action: "create",
      entityType: "owner_email",
      summary: `Sent "${subject}" (${OWNER_EMAIL_KIND_LABELS[v.kind]}) to ${people.length} Garage Admin${people.length === 1 ? "" : "s"}: ${sent} sent, ${failed} not sent`,
      after: { kind: v.kind, audience: v.audience, sent, failed },
    });
  });
  if (!sent) return { ok: false, message: failed ? "Nothing was sent. Check that email is set up (Console Settings → Emails)." : "Nothing to send." };
  return { ok: true, data: { sent, failed }, message: `Sent to ${sent} Garage Admin${sent === 1 ? "" : "s"}${failed ? `; ${failed} couldn't be sent` : ""}.` };
}
