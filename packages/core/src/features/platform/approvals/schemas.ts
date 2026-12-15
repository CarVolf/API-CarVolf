import { z } from "zod";
import { optionalGstin, optionalPincode, optionalText, requiredText } from "../../../lib/validation";

/*
 * What a garage can ask CarVolf to change, and how each requested value is re-validated
 * before it is applied. Requests are filed by src/features/settings/change-requests.ts
 * (garage name and GSTIN, branch GSTIN and registered address) and by the garage's
 * Subscription page (plan upgrades).
 */

export const CHANGE_STATUSES = ["pending", "approved", "rejected"] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export const CHANGE_STATUS_LABELS: Record<ChangeStatus, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected" };

export function parseChangeStatus(value: unknown): ChangeStatus {
  return typeof value === "string" && (CHANGE_STATUSES as readonly string[]).includes(value) ? (value as ChangeStatus) : "pending";
}

/** How a value is shown in the Current / Requested table. */
export type ValueKind = "text" | "gstin" | "address" | "plan";

type FieldDef = { label: string; type: string; kind: ValueKind; schema: z.ZodType };

/** Stored JSON uses null for "not set"; the shared field rules expect undefined. */
const nullable = <T extends z.ZodType<string | undefined, string | undefined>>(inner: T) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => v ?? undefined)
    .pipe(inner)
    .transform((v) => v ?? null);

const addressSchema = z.object({
  addressLine1: nullable(optionalText(200)),
  addressLine2: nullable(optionalText(200)),
  stateId: z.uuid("Choose a valid state.").nullable(),
  cityId: z.uuid("Choose a valid city.").nullable(),
  pincode: nullable(optionalPincode),
});
export type AddressValue = z.output<typeof addressSchema>;

const nullableGstin = nullable(optionalGstin);

/** Plan upgrade: the plan id, or { planId, cycle }. */
const planRequestSchema = z.union([
  z.uuid().transform((planId) => ({ planId, cycle: null as "monthly" | "yearly" | null })),
  z.object({ planId: z.uuid(), cycle: z.enum(["monthly", "yearly"]).nullish().transform((v) => v ?? null) }),
]);
export type PlanRequest = z.output<typeof planRequestSchema>;

export const CHANGE_FIELDS: Record<string, FieldDef> = {
  "garage.name": { label: "Garage Name", type: "Name Change", kind: "text", schema: requiredText("the garage name", 120) },
  "garage.gstin": { label: "GSTIN", type: "GSTIN Change", kind: "gstin", schema: nullableGstin },
  "branch.gstin": { label: "Branch GSTIN", type: "GSTIN Change", kind: "gstin", schema: nullableGstin },
  "branch.address": { label: "Registered Address", type: "Address Change", kind: "address", schema: addressSchema },
  "subscription.plan": { label: "Plan", type: "Plan Upgrade", kind: "plan", schema: planRequestSchema },
};

export const changeKey = (entityType: string, field: string) => `${entityType}.${field}`;

export function fieldDef(entityType: string, field: string): FieldDef | null {
  return CHANGE_FIELDS[changeKey(entityType, field)] ?? null;
}

/** Re-validate a requested value server-side. Returns the canonical value or an error message. */
export function validateRequestedValue(entityType: string, field: string, value: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  const def = fieldDef(entityType, field);
  if (!def) return { ok: false, message: "CarVolf can't apply this kind of change from the console." };
  const parsed = def.schema.safeParse(value);
  if (!parsed.success) return { ok: false, message: `The requested ${def.label} is not valid: ${parsed.error.issues[0]?.message ?? "check the value"}` };
  return { ok: true, value: parsed.data };
}

/** Compare stored JSON values the way the garage side does when filing. */
export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalise(a)) === JSON.stringify(normalise(b));
}

function normalise(v: unknown): unknown {
  if (v === undefined || v === "") return null;
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, normalise((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export const reviewNoteSchema = z.object({
  note: z.string().trim().max(500, "Keep the note under 500 characters.").optional().transform((v) => (v ? v : undefined)),
});

export const approveSchema = reviewNoteSchema.extend({
  acknowledgeStale: z.boolean().default(false),
});
export type ApproveInput = z.input<typeof approveSchema>;

export const rejectSchema = z.object({
  note: z.string().trim().min(3, "Enter why the change is rejected.").max(500, "Keep the note under 500 characters."),
});
export type RejectInput = z.input<typeof rejectSchema>;
