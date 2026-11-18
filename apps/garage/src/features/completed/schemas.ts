/** Client-safe constants and URL filter parsing for Completed Services. */

export const PAYMENT_STATES = [
  { value: "paid", label: "Paid" },
  { value: "partial", label: "Partial" },
  { value: "unpaid", label: "Unpaid" },
  { value: "overdue", label: "Overdue" },
  { value: "not_invoiced", label: "Not Invoiced" },
] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number]["value"];

export type CompletedFilters = {
  /** Calendar year of the delivery date in India time; null = all years. */
  year: number | null;
  service?: string;
  technician?: string;
  payment?: PaymentState;
  q?: string;
};

const isUuid = (v: string | undefined): v is string => !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function currentYearIST(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now));
}

/** ?year=2026|all (default: this year) · ?service=<id> · ?technician=<id> · ?payment= · ?q= */
export function parseCompletedFilters(sp: Record<string, string | string[] | undefined> | URLSearchParams, now = new Date()): CompletedFilters {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : first(sp[k]));
  const y = get("year");
  const year = y === "all" ? null : y && /^\d{4}$/.test(y) && Number(y) >= 2000 && Number(y) <= 2100 ? Number(y) : currentYearIST(now);
  const service = get("service");
  const technician = get("technician");
  const p = get("payment");
  return {
    year,
    service: isUuid(service) ? service : undefined,
    technician: isUuid(technician) ? technician : undefined,
    payment: PAYMENT_STATES.find((s) => s.value === p)?.value,
    q: get("q")?.trim().slice(0, 100) || undefined,
  };
}

/** The filters as a query string, for the CSV link. */
export function completedFilterQuery(f: CompletedFilters, now = new Date()): string {
  const p = new URLSearchParams();
  if (f.year === null) p.set("year", "all");
  else if (f.year !== currentYearIST(now)) p.set("year", String(f.year));
  if (f.service) p.set("service", f.service);
  if (f.technician) p.set("technician", f.technician);
  if (f.payment) p.set("payment", f.payment);
  if (f.q) p.set("q", f.q);
  return p.toString();
}
