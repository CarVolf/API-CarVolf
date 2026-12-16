import { z } from "zod";

/*
 * A paid garage's own primary colour for the staff app (GET /api/v1/me → garage.brandColor). Only a
 * CarVolf Super Admin sets it, from the garage's page in the console (setGarageBrandColor); the garage
 * itself cannot. One "#RRGGBB" is saved and used only while the garage's subscription status is
 * `active` (not trialing, past due, cancelled or expired). A lapse turns it off without clearing it.
 */

/** Six-digit hex, the same pattern as the database check `garage_brand_color_hex`. */
export const BRAND_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** Stored uppercase so the same colour always reads the same. */
export const brandColorSchema = z
  .string()
  .trim()
  .regex(BRAND_COLOR_PATTERN, "Enter a colour as # and six hex digits, like #E11D48.")
  .transform((v) => v.toUpperCase());

/** The console form sends the colour, or null to go back to the CarVolf default. */
export const brandColorInputSchema = z.object({ brandColor: brandColorSchema.nullable() });
export type BrandColorInput = z.input<typeof brandColorInputSchema>;

export const BRAND_COLOR_SUBSCRIPTION_STATUS = "active";

export const BRAND_COLOR_NEEDS_ACTIVE = "A brand colour needs an active subscription. This garage has none, so it can only go back to the default.";

/** Whether this subscription status lets the garage use its own colour. */
export function brandColorAllowed(subscriptionStatus: string | null | undefined): boolean {
  return subscriptionStatus === BRAND_COLOR_SUBSCRIPTION_STATUS;
}

/** The colour the app should use: the saved one while the subscription is active, otherwise null (default). */
export function effectiveBrandColor(saved: string | null | undefined, subscriptionStatus: string | null | undefined): string | null {
  if (!saved || !BRAND_COLOR_PATTERN.test(saved) || !brandColorAllowed(subscriptionStatus)) return null;
  return saved.toUpperCase();
}

/**
 * Why a change can't be saved, or null when it can. Going back to the default (null) is always
 * allowed, so a lapsed garage can still be cleared; a colour needs an active subscription.
 */
export function brandColorRefusal(next: string | null, subscriptionActive: boolean): string | null {
  return next !== null && !subscriptionActive ? BRAND_COLOR_NEEDS_ACTIVE : null;
}
