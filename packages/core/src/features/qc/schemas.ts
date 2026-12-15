import { z } from "zod";

export const qcSubmitSchema = z.object({
  inspectorStaffId: z.string().optional().transform((v) => v || null).pipe(z.uuid("Choose the inspector.").nullable()),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        section: z.string().min(1).max(60),
        item: z.string().min(1).max(160),
        passed: z.boolean({ error: "Mark each item pass or fail." }),
        remarks: z.string().trim().max(300).optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type QcSubmitInput = z.input<typeof qcSubmitSchema>;
