import { z } from "zod";

/** platform_setting key holding the "Powered by CarVolf" seal settings. */
export const BRANDING_KEY = "branding";
/** Cache tag for readers of the seal settings (garage documents and public pages). */
export const BRANDING_TAG = "platform:branding";

export const SEAL_VARIANTS = ["seal", "wordmark", "text"] as const;
export type SealVariant = (typeof SEAL_VARIANTS)[number];
export const SEAL_VARIANT_LABELS: Record<SealVariant, string> = {
  seal: "Seal artwork",
  wordmark: "Line with CarVolf logo",
  text: "Text only",
};

export const brandingSchema = z.object({
  showOnDocuments: z.boolean(),
  showOnPublicPages: z.boolean(),
  variant: z.enum(SEAL_VARIANTS, { message: "Choose how the seal looks." }),
  text: z.string().trim().min(1, "Enter the seal text.").max(40, "Keep the seal text under 40 characters."),
});
export type BrandingInput = z.input<typeof brandingSchema>;
export type BrandingSettings = z.output<typeof brandingSchema>;

export const DEFAULT_BRANDING: BrandingSettings = {
  showOnDocuments: true,
  showOnPublicPages: true,
  variant: "seal",
  text: "Powered by CarVolf",
};

/** Stored JSON → settings, falling back to the defaults for anything missing or invalid. */
export function readBranding(value: unknown): BrandingSettings {
  const parsed = brandingSchema.safeParse({ ...DEFAULT_BRANDING, ...(value && typeof value === "object" ? value : {}) });
  return parsed.success ? parsed.data : DEFAULT_BRANDING;
}
