import { z } from "zod";

const quantity = z
  .string()
  .trim()
  .refine((s) => /^\d{1,6}(\.\d{1,3})?$/.test(s) && Number(s) > 0, "Enter a quantity above 0, e.g. 1 or 3.5.");

/** The garage's parts for one service: exact parts for Service Master part types, plus its own. */
export const servicePartsSchema = z
  .object({
    rows: z
      .array(
        z.object({
          partId: z.string().trim(),
          quantity,
          /** The Service Master part type this row fills; null for the garage's own extra part. */
          masterPartId: z.uuid().nullable(),
        }),
      )
      .max(30, "Keep it to 30 parts."),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.rows.forEach((r, i) => {
      // A part type left on "Pick automatically" sends no part; own rows must choose one.
      if (!r.partId) {
        if (!r.masterPartId) ctx.addIssue({ code: "custom", path: ["rows", i, "partId"], message: "Choose a part." });
        return;
      }
      if (!/^[0-9a-f-]{36}$/i.test(r.partId)) ctx.addIssue({ code: "custom", path: ["rows", i, "partId"], message: "Choose a part." });
      if (seen.has(r.partId)) ctx.addIssue({ code: "custom", path: ["rows", i, "partId"], message: "This part is already listed." });
      seen.add(r.partId);
    });
  })
  .transform((v) => ({ rows: v.rows.filter((r) => r.partId) }));
export type ServicePartsInput = z.input<typeof servicePartsSchema>;
