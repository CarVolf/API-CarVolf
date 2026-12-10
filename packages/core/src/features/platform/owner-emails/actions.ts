"use server";

import { db } from "../../../server/db";
import { ownerEmail } from "@bms-carvolf/database/schema";
import { assertPlatform, ForbiddenError, type PlatformContext } from "../../../server/auth/session";
import { logPlatformActivity } from "../../../server/platform-audit";
import { limitByUser, tooManyMessage } from "../../../server/rate-limit";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { sendEmail, sendEmailBatch, type Outgoing } from "../../../server/email/send";
import { ownerMessageEmail, passwordResetEmail } from "../../../server/email/templates";
import { INVITE_TTL_MS } from "../../staff/invite-token";
import { unsubscribeUrl } from "../../../server/email/unsubscribe";
import { audienceSchema, OWNER_EMAIL_KIND_LABELS, ownerEmailSchema, peopleLabel, type OwnerEmailInput, type OwnerEmailValues } from "./schemas";
import { ownerResetLink, recipientsFor, type OwnerRecipient, type Recipient } from "./service";
import { readSignatures, shownSize } from "./signature";
import { ATTACHMENT_FOLDER, fileSize, MAX_ATTACHMENT_BYTES, MAX_RECIPIENTS_WITH_FILES, safeFileName, type Attachment } from "./attachments";
import { storedFileSize } from "../../../server/storage";
import { garageAppUrl } from "../../../env";

/*
 * Emails: a Super Admin writes to Garage Admins (updates, approval notices, offers), to
 * addresses they type (updates and notices), or sends password reset links. Each send is recorded with its counts.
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

type Signature = { text: string | null; image: { url: string; width: number; height: number } | null } | null;

/** The sign-off to add: the text typed now and the chosen saved signature's image, or nothing. */
async function signatureFor(v: OwnerEmailValues, userId: string): Promise<Signature> {
  if (!v.signature) return null;
  const saved = v.signatureId ? (await readSignatures(userId)).find((s) => s.id === v.signatureId) : undefined;
  const image = saved?.image ? { url: saved.image.url, ...shownSize(saved.image) } : null;
  return v.signatureText || image ? { text: v.signatureText, image } : null;
}

/**
 * The email's files as the email service fetches them, after checking each is a file we stored
 * for email attachments and measuring its real size (the browser's figure isn't trusted).
 * A message string when one isn't right.
 */
async function checkedAttachments(list: Attachment[]): Promise<{ filename: string; url: string }[] | string> {
  let total = 0;
  const out: { filename: string; url: string }[] = [];
  for (const a of list) {
    const size = await storedFileSize(a.url, ATTACHMENT_FOLDER);
    if (size == null) return `${a.name} isn't an uploaded attachment any more. Remove it and attach it again.`;
    total += size;
    out.push({ filename: safeFileName(a.name), url: /^https?:\/\//i.test(a.url) ? a.url : new URL(a.url, garageAppUrl()).toString() });
  }
  if (total > MAX_ATTACHMENT_BYTES) return `Files together are ${fileSize(total)}. Keep them under ${fileSize(MAX_ATTACHMENT_BYTES)}.`;
  return out;
}

function messageFor(v: OwnerEmailValues, to: Recipient, signature: Signature) {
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
    unsubscribeUrl: v.kind === "offer" && to.garageId ? unsubscribeUrl(to.garageId) : null,
    signature,
  });
}

/** How many Garage Admins (or typed addresses) the audience reaches. */
export async function countOwnerRecipients(input: { kind: string; audience: unknown }): Promise<ActionResult<{ people: number; garages: number }>> {
  const ctx = await superAdmin();
  if (refused(ctx)) return ctx;
  const a = audienceSchema.safeParse(input.audience);
  if (!a.success) return { ok: true, data: { people: 0, garages: 0 } };
  const list = await recipientsFor(a.data, { offer: input.kind === "offer" });
  return { ok: true, data: { people: list.length, garages: new Set(list.flatMap((r) => r.garageId ?? [])).size } };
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
  // Typed addresses get no name and no garage line, so preview them that way.
  const to: Recipient = v.audience.type === "emails" ? { garageId: null, garageName: null, garageCode: null, name: null, email: v.audience.emails[0] ?? "name@example.com", userId: null } : sample;
  const m = messageFor(v, to, await signatureFor(v, ctx.user.id));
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
  const people = await recipientsFor(v.audience, { offer: v.kind === "offer" });
  if (!people.length) return { ok: false, message: "No Garage Admins with an email match. Change who it goes to." };
  const typed = v.audience.type === "emails";
  const files = await checkedAttachments(v.attachments);
  if (typeof files === "string") return { ok: false, message: files, fieldErrors: { attachments: [files] } };
  if (files.length && people.length > MAX_RECIPIENTS_WITH_FILES) {
    return { ok: false, message: `Emails with files go one at a time: send them to ${MAX_RECIPIENTS_WITH_FILES} people or fewer, or send without files.` };
  }

  let sent = 0;
  let failed = 0;
  /** Why the first email that failed didn't go, shown to the sender. */
  let reason: string | undefined;
  if (v.kind === "password_reset") {
    if (people.length > 50) return { ok: false, message: "Send reset links to 50 people or fewer at a time." };
    for (const p of people) {
      if (!p.userId) {
        failed++;
        reason ??= `${p.name} has no login yet, so there's no password to reset.`;
        continue;
      }
      const url = await ownerResetLink(p.userId);
      const m = passwordResetEmail({ name: p.name, url, validForMs: INVITE_TTL_MS, requestedBy: "CarVolf" });
      const r = await sendEmail({ ...m, to: p.email, tag: "owner_password_reset" });
      if (r.sent) sent++;
      else {
        failed++;
        reason ??= r.reason;
      }
    }
  } else {
    const signature = await signatureFor(v, ctx.user.id);
    const msgs: Outgoing[] = people.map((p) => ({ ...messageFor(v, p, signature), to: p.email, tag: `owner_${v.kind}`, attachments: files.length ? files : undefined }));
    ({ sent, failed, reason } = await sendEmailBatch(msgs));
  }

  const subject = v.kind === "password_reset" ? "Reset your CarVolf Garage password" : v.subject!;
  await db.transaction(async (tx) => {
    await tx.insert(ownerEmail).values({ kind: v.kind, subject, audience: v.audience, recipients: people.length, sent, failed, sentBy: ctx.user.id });
    await logPlatformActivity(tx, ctx, null, {
      action: "create",
      entityType: "owner_email",
      summary: `Sent "${subject}" (${OWNER_EMAIL_KIND_LABELS[v.kind]}) to ${peopleLabel(people.length, typed)}: ${sent} sent, ${failed} not sent`,
      after: { kind: v.kind, audience: v.audience, sent, failed, ...(files.length ? { attachments: files.map((f) => f.filename) } : {}), ...(reason ? { reason } : {}) },
    });
  });
  if (!sent) return { ok: false, message: failed ? `Nothing was sent. ${reason ?? "Check that email is set up (Console Settings → Emails)."}` : "Nothing to send." };
  return { ok: true, data: { sent, failed }, message: `Sent to ${peopleLabel(sent, typed)}.${failed ? ` ${failed} couldn't be sent. ${reason ?? ""}`.trimEnd() : ""}` };
}
