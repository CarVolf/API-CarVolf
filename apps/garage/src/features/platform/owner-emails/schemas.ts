import { z } from "zod";
import { GARAGE_STATUSES } from "@/features/platform/garages/schemas";
import { attachmentsSchema } from "./attachments";

export const OWNER_EMAIL_KIND_LABELS = {
  update: "Update or Announcement",
  approval: "Approval Notice",
  offer: "Offer or Discount",
  password_reset: "Password Reset Link",
} as const;
export type OwnerEmailKindKey = keyof typeof OWNER_EMAIL_KIND_LABELS;
const KINDS = Object.keys(OWNER_EMAIL_KIND_LABELS) as [OwnerEmailKindKey, ...OwnerEmailKindKey[]];

/** The size a signature image shows at in the email: half its stored size, at most 240 px wide. */
export function shownSize(image: { width: number; height: number }): { width: number; height: number } {
  const w = Math.min(240, Math.round(image.width / 2));
  return { width: w, height: Math.round((image.height * w) / image.width) };
}

/** "3 Garage Admins" or, for typed addresses, "3 addresses". */
export function peopleLabel(n: number, typed: boolean): string {
  const word = typed ? (n === 1 ? "address" : "addresses") : n === 1 ? "Garage Admin" : "Garage Admins";
  return `${n} ${word}`;
}

/** Who a sent email went to, for the Sent list. Reads the stored audience, whatever its age. */
export function audienceLabel(a: unknown): string {
  const x = (a ?? {}) as { type?: string; statuses?: string[]; planIds?: string[]; garageIds?: string[]; emails?: string[] };
  const n = (list: unknown[] | undefined, one: string, many: string) => `${list?.length ?? 0} ${list?.length === 1 ? one : many}`;
  if (x.type === "status") return `Status: ${x.statuses?.join(", ")}`;
  if (x.type === "plan") return n(x.planIds, "plan", "plans");
  if (x.type === "garages") return n(x.garageIds, "garage", "garages");
  if (x.type === "emails") return x.emails?.length === 1 ? x.emails[0]! : n(x.emails, "address", "addresses");
  return "All garages";
}

export const AUDIENCE_TYPES = ["all", "status", "plan", "garages", "emails"] as const;

/** Most addresses one email can be typed in for; larger lists go by garage. */
export const MAX_TYPED_EMAILS = 50;
const emailAddress = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));

/**
 * Splits pasted or typed text into addresses (commas, semicolons, spaces or new lines between
 * them), lower-cased with duplicates dropped, and the pieces that aren't an address.
 */
export function parseEmailList(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const piece of text.split(/[\s,;]+/).filter(Boolean)) {
    const r = emailAddress.safeParse(piece.replace(/^<|>$/g, ""));
    if (!r.success) invalid.push(piece);
    else if (!valid.includes(r.data)) valid.push(r.data);
  }
  return { valid, invalid };
}

export const audienceSchema = z
  .object({
    type: z.enum(AUDIENCE_TYPES),
    statuses: z.array(z.enum(GARAGE_STATUSES)).default([]),
    planIds: z.array(z.uuid()).default([]),
    garageIds: z.array(z.uuid()).max(500).default([]),
    emails: z.array(emailAddress).max(MAX_TYPED_EMAILS, `Send to ${MAX_TYPED_EMAILS} addresses or fewer at a time.`).default([]),
  })
  .superRefine((a, ctx) => {
    if (a.type === "status" && !a.statuses.length) ctx.addIssue({ code: "custom", path: ["statuses"], message: "Choose at least one status." });
    if (a.type === "plan" && !a.planIds.length) ctx.addIssue({ code: "custom", path: ["planIds"], message: "Choose at least one plan." });
    if (a.type === "garages" && !a.garageIds.length) ctx.addIssue({ code: "custom", path: ["garageIds"], message: "Choose at least one garage." });
    if (a.type === "emails" && !a.emails.length) ctx.addIssue({ code: "custom", path: ["emails"], message: "Add at least one email address." });
  });
export type Audience = z.output<typeof audienceSchema>;

const optional = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep the ${label} under ${max} characters.`)
    .optional()
    .transform((v) => v || null);

export const ownerEmailSchema = z
  .object({
    kind: z.enum(KINDS),
    audience: audienceSchema,
    subject: optional(150, "subject"),
    heading: optional(120, "heading"),
    message: optional(5000, "message"),
    ctaLabel: optional(40, "button text"),
    ctaUrl: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || null)
      // https only; http://localhost is let through so the local app URL works in development.
      .refine((v) => !v || /^https:\/\/[^\s]+$/i.test(v) || /^http:\/\/localhost(:\d+)?(\/[^\s]*)?$/i.test(v), "Use a full https:// link."),
    offerCode: optional(40, "offer code"),
    validTill: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || null)
      .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Pick a date."),
    /** Add the sender's saved signature image and this sign-off under the message. */
    signature: z.boolean().default(false),
    /** Which saved signature's image to add (its sign-off comes as typed, in signatureText). */
    signatureId: z
      .string()
      .max(64)
      .optional()
      .transform((v) => v || null),
    signatureText: optional(300, "signature"),
    /** Files uploaded first (see attachments.ts); the send action checks each is ours. */
    attachments: attachmentsSchema,
  })
  .superRefine((v, ctx) => {
    if (v.kind === "password_reset") {
      if (v.audience.type !== "garages") ctx.addIssue({ code: "custom", path: ["audience", "type"], message: "Pick the garages: reset links go to chosen garages only." });
      if (v.attachments.length) ctx.addIssue({ code: "custom", path: ["attachments"], message: "Reset links go without files." });
      return;
    }
    // Offers carry a per-garage unsubscribe link, which a typed address doesn't have.
    if (v.kind === "offer" && v.audience.type === "emails") ctx.addIssue({ code: "custom", path: ["audience", "type"], message: "Send offers to garages: a typed address has no unsubscribe link." });
    if (!v.subject) ctx.addIssue({ code: "custom", path: ["subject"], message: "Enter the subject." });
    if (!v.heading) ctx.addIssue({ code: "custom", path: ["heading"], message: "Enter the heading." });
    if (!v.message) ctx.addIssue({ code: "custom", path: ["message"], message: "Write the message." });
    if (Boolean(v.ctaLabel) !== Boolean(v.ctaUrl)) ctx.addIssue({ code: "custom", path: [v.ctaLabel ? "ctaUrl" : "ctaLabel"], message: "A button needs both its text and its link." });
  });
export type OwnerEmailInput = z.input<typeof ownerEmailSchema>;
export type OwnerEmailValues = z.output<typeof ownerEmailSchema>;
