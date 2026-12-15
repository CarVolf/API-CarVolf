import { z } from "zod";
import { RWR_REASONS } from "../../config/checklists";

/** Client-safe RWR constants, URL filter parsing and the follow-up form schema. */

export const RWR_PERIODS = [
  { key: "7", label: "7 Days", days: 7 },
  { key: "30", label: "30 Days", days: 30 },
  { key: "90", label: "90 Days", days: 90 },
  { key: "all", label: "All Time", days: null },
] as const;
export type RwrPeriod = (typeof RWR_PERIODS)[number]["key"];

export const RWR_TABS = [
  { key: "awaiting", label: "Awaiting Handover" },
  { key: "handed_back", label: "Handed Back" },
  { key: "all", label: "All" },
] as const;
export type RwrTab = (typeof RWR_TABS)[number]["key"];
export const DEFAULT_RWR_PERIOD: RwrPeriod = "all";
/** Secondary tabs always open on their first tab. */
export const DEFAULT_RWR_TAB: RwrTab = RWR_TABS[0].key;

export type RwrReasonKey = keyof typeof RWR_REASONS;
export const RWR_REASON_KEYS = Object.keys(RWR_REASONS) as RwrReasonKey[];

/** Where in the visit the customer walked away (rwr_case.stage), in visit order. */
export const RWR_STAGE_LABELS = {
  check_in: "Check-In",
  inspection: "Inspection",
  estimate: "Estimate",
  service_order: "Job Card",
  delivery: "Delivery",
} as const;
export type RwrStageKey = keyof typeof RWR_STAGE_LABELS;
export const RWR_STAGE_KEYS = Object.keys(RWR_STAGE_LABELS) as RwrStageKey[];

export const FOLLOW_UP_LABELS = {
  not_contacted: "Not Contacted",
  will_return: "Will Return",
  not_interested: "Not Interested",
  returned: "Returned",
} as const;
export type FollowUpKey = keyof typeof FOLLOW_UP_LABELS;
export const FOLLOW_UP_KEYS = Object.keys(FOLLOW_UP_LABELS) as FollowUpKey[];

/** Outcomes a person can set. "returned" is set only by Check-In when the customer comes back. */
export const SETTABLE_FOLLOW_UPS = ["not_contacted", "will_return", "not_interested"] as const;

export type RwrFilters = { period: RwrPeriod; tab: RwrTab; reason?: RwrReasonKey; q?: string };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** ?period=7|30|90|all (default 30) · ?tab=awaiting|handed_back|all (default awaiting) · ?reason= · ?q= */
export function parseRwrFilters(sp: Record<string, string | string[] | undefined> | URLSearchParams): RwrFilters {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : first(sp[k]));
  const period = RWR_PERIODS.find((p) => p.key === get("period"))?.key ?? DEFAULT_RWR_PERIOD;
  const tab = RWR_TABS.find((t) => t.key === get("tab"))?.key ?? DEFAULT_RWR_TAB;
  const r = get("reason");
  const reason = r && (RWR_REASON_KEYS as string[]).includes(r) ? (r as RwrReasonKey) : undefined;
  const q = get("q")?.trim().slice(0, 100) || undefined;
  return { period, tab, reason, q };
}

/** The filters as a query string (omits defaults), for links to the CSV and the printable report. */
export function rwrFilterQuery(f: RwrFilters): string {
  const p = new URLSearchParams();
  if (f.period !== DEFAULT_RWR_PERIOD) p.set("period", f.period);
  if (f.tab !== DEFAULT_RWR_TAB) p.set("tab", f.tab);
  if (f.reason) p.set("reason", f.reason);
  if (f.q) p.set("q", f.q);
  return p.toString();
}

export function periodLabel(period: RwrPeriod): string {
  return period === "all" ? "All time" : `Last ${period} days`;
}

export const followUpSchema = z.object({
  status: z.enum(SETTABLE_FOLLOW_UPS, "Choose the follow-up outcome."),
  notes: z
    .string()
    .trim()
    .max(1000, "Keep the notes under 1000 characters.")
    .optional()
    .transform((v) => v || undefined),
  followUpOn: z
    .string()
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.iso.date("Choose a valid date.").optional()),
});
export type FollowUpInput = z.input<typeof followUpSchema>;
