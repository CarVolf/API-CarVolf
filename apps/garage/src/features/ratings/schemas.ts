import { z } from "zod";

/** What the customer sends from the rating page. */
export const ratingSchema = z.object({
  phoneLast4: z.string().trim().regex(/^\d{4}$/, "Enter the last 4 digits of your mobile number."),
  serviceRating: z.coerce.number().int().min(1, "Rate the service.").max(5),
  garageRating: z.coerce.number().int().min(1, "Rate the garage.").max(5),
  comment: z
    .string()
    .trim()
    .max(500, "Keep it under 500 characters.")
    .optional()
    .transform((v) => v || null),
});
export type RatingInput = z.input<typeof ratingSchema>;

/** "RJ-14-LN-1352" → "RJ-14-••-1352": enough for the customer to know it's theirs. */
export function maskRegistration(reg: string): string {
  const parts = reg.split("-");
  if (parts.length >= 4) return [parts[0], parts[1], "••", parts.slice(3).join("-")].join("-");
  return reg.length > 6 ? `${reg.slice(0, 2)}••••${reg.slice(-4)}` : reg;
}
