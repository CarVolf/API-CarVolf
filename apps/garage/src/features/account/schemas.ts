import { z } from "zod";

/** Replacing a temporary password from CarVolf with the person's own. */
export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter the temporary password you signed in with."),
    password: z.string().min(8, "Use at least 8 characters.").max(128, "Keep it under 128 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match." })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Choose a password different from the temporary one." });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
