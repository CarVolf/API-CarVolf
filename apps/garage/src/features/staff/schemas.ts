import { z } from "zod";
import { indianMobile, optionalDate, optionalEmail, optionalIndianMobile, optionalText, requiredText } from "@/lib/validation";
import { loginState, recordStatus, tagLabels } from "@/config/status";

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "intern"] as const;
export const STAFF_STATUSES = ["active", "disabled"] as const;
export const LOGIN_STATES = ["active", "pending", "none"] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type LoginState = (typeof LOGIN_STATES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: "Full Time",
  part_time: "Part Time",
  contract: "Contract",
  intern: "Intern",
};
export const STAFF_STATUS_LABELS = tagLabels(recordStatus);
export const LOGIN_STATE_LABELS: Record<LoginState, string> = tagLabels(loginState);

const optionalUuid = z.uuid().optional().or(z.literal("").transform(() => undefined));

/** Rupees as typed ("25,000" or "25000.50") → paise; "" → undefined. */
const optionalSalary = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    const clean = (v ?? "").replace(/[₹,\s]/g, "");
    if (!clean) return undefined;
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) {
      ctx.addIssue({ code: "custom", message: "Enter the monthly salary in rupees, e.g. 25000." });
      return z.NEVER;
    }
    return Math.round(Number(clean) * 100);
  });

/** One schema for the staff form (client) and the actions (server). */
export const staffSchema = z
  .object({
    name: requiredText("the full name", 120),
    phone: indianMobile,
    email: optionalEmail,
    roleId: z.uuid("Choose a role."),
    designation: optionalText(80),
    department: optionalText(80),
    branchIds: z.array(z.uuid()).min(1, "Choose at least one branch."),
    homeBranchId: z.uuid("Choose the home branch."),
    joiningDate: optionalDate,
    employmentType: z.enum(EMPLOYMENT_TYPES),
    shift: optionalText(60),
    reportingToId: optionalUuid,
    skills: z
      .string()
      .optional()
      .transform((v) =>
        (v ?? "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 20),
      ),
    isDriver: z.boolean(),
    emergencyName: optionalText(120),
    emergencyPhone: optionalIndianMobile,
    emergencyRelation: optionalText(40),
    /** Only rendered and accepted with the staff settings right. */
    salary: optionalSalary,
    status: z.enum(STAFF_STATUSES),
    /** Create only: give login access straight away (needs an email). */
    giveLogin: z.boolean().optional(),
  })
  .refine((v) => v.branchIds.includes(v.homeBranchId), {
    path: ["homeBranchId"],
    message: "The home branch must be one of the selected branches.",
  })
  .refine((v) => !v.giveLogin || !!v.email, {
    path: ["email"],
    message: "Enter an email to give login access. It becomes their sign-in ID.",
  });

/** Result of giving login access: a one-time link, or none when they already have a password. */
export type LoginLink = { url: string | null; message: string };

export type StaffInput = z.input<typeof staffSchema>;
export type StaffValues = z.output<typeof staffSchema>;

export const roleCreateSchema = z.object({
  name: requiredText("the role name", 60),
  description: optionalText(200),
  /** Copy permissions from this role; blank starts with none. */
  fromRoleId: optionalUuid,
});
export type RoleCreateInput = z.input<typeof roleCreateSchema>;

export const rolePermissionsSchema = z.object({
  name: requiredText("the role name", 60).optional(),
  description: optionalText(200),
  permissions: z.record(z.string(), z.array(z.string())),
});
export type RolePermissionsInput = z.input<typeof rolePermissionsSchema>;

export const setPasswordSchema = z
  .object({
    uid: z.string().min(1).max(100),
    token: z.string().min(20).max(200),
    password: z.string().min(8, "Use at least 8 characters.").max(128, "Keep it under 128 characters."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords don't match." });
export type SetPasswordInput = z.input<typeof setPasswordSchema>;
