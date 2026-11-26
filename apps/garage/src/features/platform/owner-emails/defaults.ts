import type { OwnerEmailInput, OwnerEmailKindKey } from "./schemas";

/*
 * What Write Email starts with. Shared by the page (which works out the first recipient count and
 * preview on the server) and the composer (which starts its fields from the same values), so the
 * first preview matches the form without a call from the browser while the page loads.
 */

/** Starting text per kind, filled in only while the fields are still empty. */
export const PRESETS: Partial<Record<OwnerEmailKindKey, { subject: string; heading: string; message: string; ctaLabel?: string }>> = {
  update: {
    subject: "What's new in CarVolf Garage",
    heading: "What's new this month",
    message: "We've added a few things to make your day at the counter faster.\n\nOpen CarVolf Garage to see them.",
    ctaLabel: "Open CarVolf Garage",
  },
  approval: {
    subject: "Your garage is approved on CarVolf Garage",
    heading: "Your garage is approved",
    message: "Your garage is now live on CarVolf Garage. You can create job cards, estimates and invoices.",
    ctaLabel: "Sign In",
  },
  offer: {
    subject: "20% off CarVolf Professional this month",
    heading: "20% off CarVolf Professional",
    message: "Move to the Professional plan this month and save 20% on your first year.\n\nUse the code below when you upgrade, or reply to this email and we'll set it up for you.",
    ctaLabel: "See Plans",
  },
};


/** The form as it opens: an update to Garage Admins of active and trial garages. */
export function startingEmail(appUrl: string, signature: { id: string; text: string | null } | null): OwnerEmailInput {
  const p = PRESETS.update!;
  return {
    kind: "update",
    audience: { type: "all", statuses: ["active", "trial"], planIds: [], garageIds: [], emails: [] },
    subject: p.subject,
    heading: p.heading,
    message: p.message,
    ctaLabel: p.ctaLabel ?? "",
    ctaUrl: appUrl,
    offerCode: "",
    validTill: "",
    signature: Boolean(signature),
    signatureId: signature?.id ?? "",
    signatureText: signature?.text ?? "",
  };
}
