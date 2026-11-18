/*
 * Calendar maths for billing screens, on India-time dates ("YYYY-MM-DD" strings). Pure and
 * client-safe; callers pass today's IST date (billing.todayIST) so results are testable.
 */

export const PERIODS = ["month", "last_month", "fy"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABELS: Record<Period, string> = { month: "This Month", last_month: "Last Month", fy: "This Financial Year" };

/** "2026-11" + n months → "2027-01". */
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Half-open date range [from, to) for a period, as IST calendar dates. */
export function periodRange(period: Period, today: string): { from: string; to: string } {
  const ym = today.slice(0, 7);
  if (period === "month") return { from: `${ym}-01`, to: `${addMonths(ym, 1)}-01` };
  if (period === "last_month") return { from: `${addMonths(ym, -1)}-01`, to: `${ym}-01` };
  const y = Number(today.slice(0, 4));
  const start = Number(today.slice(5, 7)) >= 4 ? y : y - 1;
  return { from: `${start}-04-01`, to: `${start + 1}-04-01` };
}

/** The last `n` months ending with today's, oldest first: ["2026-06", …, "2026-11"]. */
export function lastMonths(today: string, n: number): string[] {
  const ym = today.slice(0, 7);
  return Array.from({ length: n }, (_, i) => addMonths(ym, i - (n - 1)));
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11" → "Nov 2026". */
export function monthLabel(ym: string): string {
  return `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}

/** Whole days from the due date to today; 0 or less when not yet due. */
export function daysPastDue(dueDate: string | null, today: string): number {
  if (!dueDate) return 0;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) / 864e5);
}

export const AGE_BUCKETS = ["0-30", "31-60", "61-90", "90+"] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];
export const AGE_BUCKET_LABELS: Record<AgeBucket, string> = { "0-30": "0–30 Days", "31-60": "31–60 Days", "61-90": "61–90 Days", "90+": "90+ Days" };

/** Ageing by days past the due date. Not yet due counts as 0–30. */
export function ageBucket(daysOverdue: number): AgeBucket {
  if (daysOverdue <= 30) return "0-30";
  if (daysOverdue <= 60) return "31-60";
  if (daysOverdue <= 90) return "61-90";
  return "90+";
}

/** Inclusive day bounds for a bucket, for SQL filters (min null = no lower bound). */
export function bucketBounds(b: AgeBucket): { min: number | null; max: number | null } {
  return { "0-30": { min: null, max: 30 }, "31-60": { min: 31, max: 60 }, "61-90": { min: 61, max: 90 }, "90+": { min: 91, max: null } }[b];
}
