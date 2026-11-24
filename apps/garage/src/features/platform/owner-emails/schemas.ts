import { z } from "zod";
import { GARAGE_STATUSES } from "@/features/platform/garages/schemas";

export const OWNER_EMAIL_KIND_LABELS = {
  update: "Update or Announcement",
  approval: "Approval Notice",
  offer: "Offer or Discount",
  password_reset: "Password Reset Link",
} as const;
export type OwnerEmailKindKey = keyof typeof OWNER_EMAIL_KIND_LABELS;
const KINDS = Object.keys(OWNER_EMAIL_KIND_LABELS) as [OwnerEmailKindKey, ...OwnerEmailKindKey[]];

export const AUDIENCE_TYPES = ["all", "status", "plan", "garages"] as const;

export const audienceSchema = z
  .object({
    type: z.enum(AUDIENCE_TYPES),
    statuses: z.array(z.enum(GARAGE_STATUSES)).default([]),
    planIds: z.array(z.uuid()).default([]),
    garageIds: z.array(z.uuid()).max(500).default([]),
  })
  .superRefine((a, ctx) => {
    if (a.type === "status" && !a.statuses.length) ctx.addIssue({ code: "custom", path: ["statuses"], message: "Choose at least one status." });
    if (a.type === "plan" && !a.planIds.length) ctx.addIssue({ code: "custom", path: ["planIds"], message: "Choose at least one plan." });
    if (a.type === "garages" && !a.garageIds.length) ctx.addIssue({ code: "custom", path: ["garageIds"], message: "Choose at least one garage." });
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
  })
  .superRefine((v, ctx) => {
    if (v.kind === "password_reset") {
      if (v.audience.type !== "garages") ctx.addIssue({ code: "custom", path: ["audience", "type"], message: "Pick the garages: reset links go to chosen garages only." });
      return;
    }
    if (!v.subject) ctx.addIssue({ code: "custom", path: ["subject"], message: "Enter the subject." });
    if (!v.heading) ctx.addIssue({ code: "custom", path: ["heading"], message: "Enter the heading." });
    if (!v.message) ctx.addIssue({ code: "custom", path: ["message"], message: "Write the message." });
    if (Boolean(v.ctaLabel) !== Boolean(v.ctaUrl)) ctx.addIssue({ code: "custom", path: [v.ctaLabel ? "ctaUrl" : "ctaLabel"], message: "A button needs both its text and its link." });
  });
export type OwnerEmailInput = z.input<typeof ownerEmailSchema>;
export type OwnerEmailValues = z.output<typeof ownerEmailSchema>;
