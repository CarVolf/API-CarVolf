import { z } from "zod";
import { optionalEmail, optionalIndianMobile } from "@/lib/validation";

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

/**
 * My Profile: the signed-in person's own name, mobile and recovery email. The sign-in email is
 * their ID and isn't edited here; the recovery email must be a different address.
 */
export const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120, "Keep the name under 120 characters."),
  phone: optionalIndianMobile,
  recoveryEmail: optionalEmail,
});

export const SAME_AS_SIGN_IN = "Use a different email from the one you sign in with.";
export type ProfileInput = z.input<typeof profileSchema>;

/** My Profile → Change Password. */
export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Enter your current password."),
    password: z.string().min(8, "Use at least 8 characters.").max(128, "Keep it under 128 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match." })
  .refine((v) => v.password !== v.current, { path: ["password"], message: "Choose a password different from your current one." });
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;
