import { z } from "zod";

import { indianMobile } from "@/lib/validation";

/** Client-safe delivery constants and form schemas (shared with the server actions). */

/** Handover items ticked by the advisor and stored in delivery.checklist. */
export const MANUAL_CHECKS = [
  { key: "washed", label: "Vehicle washed and cleaned" },
  { key: "belongings_returned", label: "Customer belongings returned" },
  { key: "old_parts_returned", label: "Old parts handed over" },
  { key: "keys_documents", label: "Keys and service documents handed over" },
] as const;
export type ManualCheckKey = (typeof MANUAL_CHECKS)[number]["key"];
export const MANUAL_CHECK_KEYS = MANUAL_CHECKS.map((c) => c.key) as [ManualCheckKey, ...ManualCheckKey[]];

export const MAX_OTP_ATTEMPTS = 5;

/** Delivered vehicles live under Completed Jobs, so this page only lists what is still to leave. */
export const DELIVERY_TABS = ["ready", "gate_pass_issued", "all"] as const;
export type DeliveryTab = (typeof DELIVERY_TABS)[number];
export const DELIVERY_TAB_LABELS: Record<DeliveryTab, string> = {
  ready: "Ready for Delivery",
  gate_pass_issued: "Gate Pass Issued",
  all: "All",
};

export type DeliveryStatus = "ready" | "gate_pass_issued" | "delivered";

export type BillState = "paid" | "partial" | "unpaid" | "pay_later" | "not_issued";

/** Bill tag for a job's invoice (issued wins over a draft; void counts as none). */
export function billStateOf(inv: { status: string; paymentStatus: string; payLater: boolean } | null | undefined): BillState {
  if (!inv || inv.status !== "issued") return "not_issued";
  if (inv.paymentStatus === "paid") return "paid";
  if (inv.payLater) return "pay_later";
  return inv.paymentStatus === "partial" ? "partial" : "unpaid";
}

export const RELATION_OPTIONS = [
  { value: "owner", label: "Owner" },
  { value: "family", label: "Family Member" },
  { value: "driver", label: "Driver" },
  { value: "company_representative", label: "Company Representative" },
  { value: "other", label: "Other" },
] as const;
export const RELATION_LABELS = Object.fromEntries(RELATION_OPTIONS.map((o) => [o.value, o.label])) as Record<(typeof RELATION_OPTIONS)[number]["value"], string>;

export const ID_PROOF_OPTIONS = [
  { value: "driving_licence", label: "Driving Licence" },
  { value: "aadhaar", label: "Aadhaar" },
  { value: "pan", label: "PAN" },
  { value: "voter_id", label: "Voter ID" },
  { value: "passport", label: "Passport" },
  { value: "company_id", label: "Company ID" },
  { value: "other", label: "Other" },
] as const;
export const ID_PROOF_LABELS = Object.fromEntries(ID_PROOF_OPTIONS.map((o) => [o.value, o.label])) as Record<(typeof ID_PROOF_OPTIONS)[number]["value"], string>;


const enumOf = <T extends readonly { value: string }[]>(opts: T) => opts.map((o) => o.value) as [T[number]["value"], ...T[number]["value"][]];

/**
 * Last 4 characters of the ID only. Anything longer is refused rather than trimmed, so a full
 * Aadhaar or PAN never reaches the server log or the database.
 */
export const idLast4 = z
  .string()
  .trim()
  .transform((v) => v.replace(/\s/g, "").toUpperCase())
  .refine((v) => /^[A-Z0-9]{4}$/.test(v), "Enter only the last 4 letters or digits of the ID.");

/** Blank form values ("" from an empty field) as not given. */
const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

export const gatePassSchema = z
  .object({
  receiverName: z.string().trim().min(2, "Enter the receiver's name.").max(80, "Keep the name under 80 characters."),
  receiverPhone: indianMobile,
  relation: z.enum(enumOf(RELATION_OPTIONS), { error: "Choose the receiver's relation to the owner." }),
  /** Optional: record the ID shown when there is one. */
  idProofType: z.preprocess(blank, z.enum(enumOf(ID_PROOF_OPTIONS), { error: "Choose the ID shown." }).optional()),
  idProofLast4: z.preprocess(blank, idLast4.optional()),
  odometerOut: z
    .string()
    .trim()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => /^\d{1,7}$/.test(v), "Enter the odometer reading in km.")
    .transform(Number),
  remarks: z.string().trim().max(300, "Keep remarks under 300 characters.").optional(),
  })
  // The last 4 characters mean nothing without which ID they belong to.
  .refine((v) => !v.idProofLast4 || v.idProofType, { path: ["idProofType"], message: "Choose which ID these 4 characters are from." });
export type GatePassFormInput = z.input<typeof gatePassSchema>;
export type GatePassInput = z.output<typeof gatePassSchema>;

export const otpSchema = z.object({ otp: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP.") });
export type OtpInput = z.input<typeof otpSchema>;

export const reasonSchema = z.object({ reason: z.string().trim().min(3, "Give a reason.").max(300, "Keep the reason under 300 characters.") });
export type ReasonInput = z.input<typeof reasonSchema>;

/** GP-0077 (the prefix can be changed per garage). */
export const GATE_PASS_NUMBER = /^[A-Z0-9]{1,6}-\d{4,6}$/i;
