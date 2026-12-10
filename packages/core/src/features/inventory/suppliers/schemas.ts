import { z } from "zod";
import { rupeesToPaise } from "../../../lib/money";
import { indianPhone, optionalEmail, optionalGstin, optionalPan, optionalText, requiredText } from "../../../lib/validation";

/** Stored as the label itself (the seed uses the same strings). */
export const SUPPLIER_TYPES = ["Auto Parts Distributor", "Manufacturer", "Wholesaler", "Retailer", "Service Provider"] as const;

/** Payment terms in days; 0 = due on receipt. */
export const PAYMENT_TERMS = [0, 15, 30, 45] as const;

export function paymentTermsLabel(days: number | null | undefined): string {
  if (days == null) return "—";
  return days === 0 ? "Due on Receipt" : `Net ${days}`;
}

export const PAYMENT_TERM_OPTIONS = PAYMENT_TERMS.map((d) => ({ value: String(d), label: paymentTermsLabel(d) }));

export type BankDetails = { holder?: string; bank?: string; accountNumber?: string; ifsc?: string };

/** "123456784321" → "•••• 4321". Never send or log the full number without the settings right. */
export function maskAccountNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  return `•••• ${value.slice(-4)}`;
}

/** Bank details safe to show without the inventory "settings" right. */
export function maskBankDetails(b: BankDetails | null | undefined): BankDetails | null {
  if (!b || !Object.values(b).some(Boolean)) return null;
  return { ...b, accountNumber: maskAccountNumber(b.accountNumber) ?? undefined };
}

const optionalTerms = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? Number(v) : undefined))
  .pipe(z.number().int().min(0).max(365, "Payment terms can't exceed 365 days.").optional());

/** Rupees as typed ("50,000") → paise; blank = no limit. */
const optionalRupees = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const n = Number(v.replace(/[₹,\s]/g, ""));
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: "custom", message: "Enter an amount in rupees." });
      return z.NEVER;
    }
    return rupeesToPaise(n);
  });

export const supplierSchema = z.object({
  name: requiredText("the supplier name", 160),
  type: z.enum(SUPPLIER_TYPES).optional().or(z.literal("").transform(() => undefined)),
  gstin: optionalGstin,
  pan: optionalPan,
  contactPerson: optionalText(120),
  phone: indianPhone,
  email: optionalEmail,
  address: optionalText(500),
  paymentTermsDays: optionalTerms,
  creditLimit: optionalRupees,
  bankHolder: optionalText(120),
  bankName: optionalText(120),
  bankAccountNumber: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/\s/g, "") : undefined))
    .pipe(z.string().regex(/^\d{9,18}$/, "Enter a 9 to 18-digit account number.").optional()),
  bankIfsc: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined))
    .pipe(z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter an 11-character IFSC, e.g. HDFC0001234.").optional()),
  isDefault: z.boolean(),
  isActive: z.boolean(),
});

export type SupplierInput = z.input<typeof supplierSchema>;
export type SupplierValues = z.output<typeof supplierSchema>;

export function bankDetailsFrom(v: SupplierValues): BankDetails | null {
  const b: BankDetails = { holder: v.bankHolder, bank: v.bankName, accountNumber: v.bankAccountNumber, ifsc: v.bankIfsc };
  return Object.values(b).some(Boolean) ? (JSON.parse(JSON.stringify(b)) as BankDetails) : null;
}
