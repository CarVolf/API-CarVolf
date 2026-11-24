import { z } from "zod";
import { PLATFORM_AREAS, type PlatformArea } from "@/config/modules";
import { optionalEmail, optionalIndianMobile } from "@/lib/validation";
import { personalShape } from "@/features/account/schemas";

export const ADMIN_ROLES = ["super_admin", "admin"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = { super_admin: "Super Admin", admin: "Admin" };

export const ADMIN_STATUSES = ["active", "invited", "disabled"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

const AREA_KEYS = PLATFORM_AREAS.map((a) => a.key) as [PlatformArea, ...PlatformArea[]];
export const AREA_LABELS = Object.fromEntries(PLATFORM_AREAS.map((a) => [a.key, a.label])) as Record<PlatformArea, string>;

/** Mobile and recovery email: how CarVolf reaches an admin and confirms it's them before a reset. */
const contactShape = {
  phone: optionalIndianMobile,
  recoveryEmail: optionalEmail,
};
export const SAME_AS_SIGN_IN = "Use a different email from the sign-in email.";

const accessShape = {
  role: z.enum(ADMIN_ROLES, { message: "Choose a role." }),
  areas: z.array(z.enum(AREA_KEYS)),
};
function requireAreas(v: { role: AdminRole; areas: PlatformArea[] }, ctx: z.RefinementCtx) {
  if (v.role === "admin" && v.areas.length === 0) ctx.addIssue({ code: "custom", path: ["areas"], message: "Choose at least one area for an Admin." });
}
// Super Admins open every area; an explicit list would only drift.
const normaliseAreas = <T extends { role: AdminRole; areas: PlatformArea[] }>(v: T): T => ({
  ...v,
  areas: v.role === "super_admin" ? [] : [...new Set(v.areas)].sort(),
});

export const inviteAdminSchema = z
  .object({
    name: z.string().trim().min(1, "Enter their name.").max(80, "Keep the name under 80 characters."),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
    ...contactShape,
    ...accessShape,
  })
  .superRefine(requireAreas)
  .refine((v) => !v.recoveryEmail || v.recoveryEmail !== v.email, { path: ["recoveryEmail"], message: SAME_AS_SIGN_IN })
  .transform(normaliseAreas);
export type InviteAdminInput = z.input<typeof inviteAdminSchema>;

export const updateAdminSchema = z
  .object({
    /** Left out: the name stays as it is. */
    name: z.string().trim().min(1, "Enter their name.").max(80, "Keep the name under 80 characters.").optional(),
    ...contactShape,
    ...personalShape,
    ...accessShape,
  })
  .superRefine(requireAreas)
  .transform(normaliseAreas);
export type UpdateAdminInput = z.input<typeof updateAdminSchema>;

/** Shown once after an invite or resend. `url` is null when they already have a password. */
export type InviteLink = { url: string | null; message: string };
