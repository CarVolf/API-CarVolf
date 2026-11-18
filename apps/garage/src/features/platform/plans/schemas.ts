import { z } from "zod";
import { ALWAYS_ON, isModuleKey, type ModuleKey } from "@/config/modules";
import { rupeesToPaise } from "@/lib/money";
import { optionalText, requiredText } from "@/lib/validation";
import { subscriptionStatus } from "@/config/status";

/*
 * Plans console: catalogue, plan access (plan_module), subscriptions and add-ons.
 * Money is stored in paise and entered in rupees. `priceYearly` is the per-month price when
 * billed yearly (₹2,490 against ₹2,999 monthly), matching src/features/subscription/rules.ts.
 */

const code = (label: string) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{1,31}$/, `Use 2–32 lowercase letters, digits or _ for the ${label} code, starting with a letter.`);

/** "" = null (contact sales / unlimited); otherwise rupees with up to 2 decimals. */
const optionalRupees = (label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      const clean = v.replace(/[₹,\s]/g, "");
      if (!clean) return null;
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) {
        ctx.addIssue({ code: "custom", message: `Enter the ${label} in rupees, e.g. 2999 or 2999.50.` });
        return z.NEVER;
      }
      return rupeesToPaise(clean);
    });

const rupees = (label: string) =>
  optionalRupees(label).refine((v): v is number => v !== null, `Enter the ${label} in rupees.`);

const optionalCount = (label: string, max = 1_000_000) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > max) {
        ctx.addIssue({ code: "custom", message: `Enter a whole number of ${label} from 1, or leave blank for unlimited.` });
        return z.NEVER;
      }
      return Number(v);
    });

const wholeNumber = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max, `Enter ${label} from ${min} to ${max}.`)
    .transform(Number);

export const planSchema = z.object({
  code: code("plan"),
  name: requiredText("the plan name", 60),
  description: optionalText(300).transform((v) => v ?? null),
  priceMonthly: optionalRupees("monthly price"),
  priceYearly: optionalRupees("yearly price per month"),
  maxBranches: optionalCount("branches", 1000),
  maxStaff: optionalCount("staff", 100_000),
  maxVehiclesPerMonth: optionalCount("vehicles", 10_000_000),
  trialDays: wholeNumber("trial days", 0, 90),
  sortOrder: wholeNumber("a display order", 0, 99),
  isPopular: z.boolean(),
  isPublic: z.boolean(),
  isActive: z.boolean(),
});
export type PlanInput = z.input<typeof planSchema>;
export type PlanValues = z.output<typeof planSchema>;

export const ADDON_UNITS = [
  { value: "month", label: "Per Month" },
  { value: "user", label: "Per User" },
  { value: "branch", label: "Per Branch" },
  { value: "booking", label: "Per Booking" },
  { value: "credit_pack", label: "Per Credit Pack" },
  { value: "gb", label: "Per GB" },
] as const;
export const ADDON_UNIT_LABELS: Record<string, string> = Object.fromEntries(ADDON_UNITS.map((u) => [u.value, u.label]));

export const addonSchema = z.object({
  code: code("add-on"),
  name: requiredText("the add-on name", 80),
  unit: z.enum(ADDON_UNITS.map((u) => u.value) as [string, ...string[]], "Choose a unit."),
  price: rupees("price"),
  isActive: z.boolean(),
});
export type AddonInput = z.input<typeof addonSchema>;

export const planAccessSchema = z.object({
  planId: z.uuid(),
  modules: z.array(z.string()).max(200),
  /** Set after the admin has seen which garages lose a module. */
  acknowledge: z.boolean().default(false),
});
export type PlanAccessInput = z.input<typeof planAccessSchema>;

/** Known module keys, always-on modules added, duplicates dropped, in registry order. */
export function normalisePlanModules(keys: readonly string[]): ModuleKey[] {
  const set = new Set<string>([...keys.filter(isModuleKey), ...ALWAYS_ON]);
  return [...set].filter(isModuleKey).sort();
}

// ---------- Subscriptions ----------

export type SubscriptionStatus = keyof typeof subscriptionStatus;

/** Statuses that bring in money for MRR. A trial isn't revenue yet. */
const PAYING = new Set(["active", "past_due"]);

/**
 * Monthly recurring revenue of one subscription, in paise. Uses the agreed price for the period
 * when set (monthly as is, yearly ÷ 12), else the plan's list price (priceYearly is already
 * per month). null = contact-sales plan with no agreed price.
 */
export function subscriptionMrr(
  sub: { status: string; cycle: "monthly" | "yearly"; price: number | null },
  planPrices: { priceMonthly: number | null; priceYearly: number | null },
): number | null {
  if (!PAYING.has(sub.status)) return 0;
  if (sub.price != null) return sub.cycle === "yearly" ? Math.round(sub.price / 12) : sub.price;
  return sub.cycle === "yearly" ? planPrices.priceYearly : planPrices.priceMonthly;
}

export const SUBSCRIPTION_FILTERS = {
  status: ["live", "trialing", "active", "past_due", "cancelled", "expired", "all"] as const,
  cycle: ["monthly", "yearly"] as const,
};

export function parseSubscriptionFilters(sp: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const status = one(sp.status);
  const cycle = one(sp.cycle);
  const planId = one(sp.plan);
  return {
    status: (SUBSCRIPTION_FILTERS.status as readonly string[]).includes(status ?? "") ? (status as (typeof SUBSCRIPTION_FILTERS.status)[number]) : "live",
    cycle: (SUBSCRIPTION_FILTERS.cycle as readonly string[]).includes(cycle ?? "") ? (cycle as "monthly" | "yearly") : undefined,
    planId: planId && /^[0-9a-f-]{36}$/i.test(planId) ? planId : undefined,
  };
}
export type SubscriptionFilters = ReturnType<typeof parseSubscriptionFilters>;

/** Rupees for a form field from paise ("" for null). */
export function paiseToInput(paise: number | null): string {
  if (paise == null) return "";
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
