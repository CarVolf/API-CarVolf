import type { AttendanceRules, LeaveType } from "./settings";

/*
 * Attendance maths, pure so it is unit-tested and shared by pages and actions. Days are
 * "YYYY-MM-DD" strings in India time; times of day are minutes since midnight IST.
 */

const IST_OFFSET_MIN = 330;
const DAY_MIN = 1440;

export type DayStatus = "present" | "absent" | "half_day" | "leave" | "holiday";

/** What one person's day shows: a stored status refined by late/overtime, or a derived one. */
export type DayKind = "present" | "late" | "overtime" | "half_day" | "absent" | "leave" | "week_off" | "holiday" | "open" | "not_employed";

/** Short codes for the monthly register grid. */
export const DAY_CODES: Record<Exclude<DayKind, "open" | "not_employed">, string> = {
  present: "P",
  late: "L",
  overtime: "OT",
  half_day: "HD",
  absent: "A",
  leave: "LV",
  week_off: "WO",
  holiday: "H",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Calendar day in India for an instant. */
export function dayIST(at: Date): string {
  const t = new Date(at.getTime() + IST_OFFSET_MIN * 60_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Minutes since midnight in India for an instant. */
export function minutesIST(at: Date): number {
  const t = new Date(at.getTime() + IST_OFFSET_MIN * 60_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

/** The instant for a day and an "HH:mm" time in India. */
export function atIST(day: string, time: string): Date {
  return new Date(`${day}T${time}:00+05:30`);
}

export function toHHMM(minutes: number): string {
  const m = ((Math.round(minutes) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** "9:00 AM" for minutes since midnight. */
export function clockLabel(minutes: number): string {
  const m = ((Math.round(minutes) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${pad(m % 60)} ${h < 12 ? "AM" : "PM"}`;
}

/** "9:05 AM" for an instant, in India time. */
export function timeIST(at: Date | null | undefined): string {
  return at ? clockLabel(minutesIST(at)) : "—";
}

/** "8h 05m". */
export function durationLabel(minutes: number | null | undefined): string {
  if (minutes == null || minutes <= 0) return "—";
  return `${Math.floor(minutes / 60)}h ${pad(Math.round(minutes % 60))}m`;
}

/** Time choices for a select, every `step` minutes ("09:30" → "9:30 AM"). */
export function timeOptions(step = 30): { value: string; label: string }[] {
  return Array.from({ length: DAY_MIN / step }, (_, i) => ({ value: toHHMM(i * step), label: clockLabel(i * step) }));
}

export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, inclusive. Empty when `to` is before `from`. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/* ---------- months ---------- */

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "2026-12" from a query param, or the current month. */
export function monthParam(value: unknown, today: string): string {
  return typeof value === "string" && MONTH_RE.test(value) ? value : today.slice(0, 7);
}

export function monthDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`);
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/* ---------- shifts ---------- */

export type Shift = { start: number; end: number; length: number; label: string };

function toMinutes(h: string, m: string | undefined, ap: string | undefined): number | null {
  let hour = Number(h);
  const min = Number(m ?? 0);
  if (!Number.isFinite(hour) || min > 59) return null;
  if (ap) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (/p/i.test(ap) ? 12 : 0);
  } else if (hour > 23) return null;
  return hour * 60 + min;
}

/**
 * A person's shift from the free-text Shift on their staff record ("9:00 AM – 6:00 PM",
 * "9 AM-6 PM", "09:00-18:00"), else the garage's default shift. A shift that ends at or before
 * it starts runs past midnight.
 */
export function parseShift(text: string | null | undefined, rules: Pick<AttendanceRules, "shiftStart" | "shiftEnd">): Shift {
  const match = text?.match(/(\d{1,2})(?:[:.](\d{2}))?\s*([ap]\.?m\.?)?\s*(?:-|–|—|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*([ap]\.?m\.?)?/i);
  let start: number | null = null;
  let end: number | null = null;
  if (match) {
    start = toMinutes(match[1]!, match[2], match[3]);
    end = toMinutes(match[4]!, match[5], match[6]);
  }
  if (start == null || end == null) {
    const [sh, sm] = rules.shiftStart.split(":");
    const [eh, em] = rules.shiftEnd.split(":");
    start = Number(sh) * 60 + Number(sm);
    end = Number(eh) * 60 + Number(em);
  }
  if (end <= start) end += DAY_MIN;
  return { start, end, length: end - start, label: `${clockLabel(start)} – ${clockLabel(end)}` };
}

/* ---------- a recorded day ---------- */

export type Assessment = { status: DayStatus; lateMinutes: number; overtimeMinutes: number };

/**
 * Late and overtime for a day with times. Late counts from the shift start once past the grace
 * period; a present day shorter than the half-day threshold becomes a half day; overtime is time
 * beyond the shift length once past the overtime threshold.
 */
export function assess(
  day: { status: DayStatus; checkIn: Date | null; checkOut: Date | null },
  shift: Shift,
  rules: Pick<AttendanceRules, "graceMinutes" | "halfDayMinutes" | "overtimeAfterMinutes">,
): Assessment {
  let { status } = day;
  let lateMinutes = 0;
  let overtimeMinutes = 0;
  if (day.checkIn && (status === "present" || status === "half_day")) {
    let inAt = minutesIST(day.checkIn);
    // A night shift checked into after midnight is late by the evening start, not early.
    if (shift.end > DAY_MIN && inAt < shift.start - 12 * 60) inAt += DAY_MIN;
    if (inAt > shift.start + rules.graceMinutes) lateMinutes = inAt - shift.start;
  }
  if (day.checkIn && day.checkOut && (status === "present" || status === "half_day")) {
    const worked = workedMinutes(day.checkIn, day.checkOut)!;
    if (status === "present" && rules.halfDayMinutes > 0 && worked < rules.halfDayMinutes) status = "half_day";
    const extra = worked - shift.length;
    if (extra > rules.overtimeAfterMinutes) overtimeMinutes = extra;
  }
  return { status, lateMinutes, overtimeMinutes };
}

export function workedMinutes(checkIn: Date | null | undefined, checkOut: Date | null | undefined): number | null {
  if (!checkIn || !checkOut) return null;
  return Math.max(0, Math.round((checkOut.getTime() - checkIn.getTime()) / 60_000));
}

/* ---------- a day on the register ---------- */

export type DayRecord = {
  day: string;
  status: DayStatus;
  checkIn: Date | null;
  checkOut: Date | null;
  lateMinutes: number;
  overtimeMinutes: number;
  leaveType: LeaveType | null;
};

export type Calendar = { today: string; weekOff: readonly number[]; holidays: ReadonlyMap<string, string> };

/**
 * What a day shows for one person. Recorded days win; otherwise a holiday or week off, absent
 * once a working day has passed, and "open" for today and later.
 */
export function dayKind(rec: Pick<DayRecord, "status" | "lateMinutes" | "overtimeMinutes"> | undefined, day: string, cal: Calendar, joiningDate?: string | null): DayKind {
  if (rec) {
    if (rec.status === "present") return rec.overtimeMinutes > 0 ? "overtime" : rec.lateMinutes > 0 ? "late" : "present";
    return rec.status;
  }
  if (joiningDate && day < joiningDate) return "not_employed";
  if (cal.holidays.has(day)) return "holiday";
  if (cal.weekOff.includes(weekday(day))) return "week_off";
  return day < cal.today ? "absent" : "open";
}

export type MonthSummary = {
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  leave: number;
  overtimeMinutes: number;
  /** Present days (half days count half) over working days so far, as a whole percent. */
  percent: number;
};

/** Totals for one person over the given days, up to today. */
export function summarize(records: ReadonlyMap<string, DayRecord>, days: readonly string[], cal: Calendar, joiningDate?: string | null): MonthSummary {
  const s = { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, overtimeMinutes: 0 };
  for (const day of days) {
    if (day > cal.today) break;
    const rec = records.get(day);
    const kind = dayKind(rec, day, cal, joiningDate);
    if (kind === "present" || kind === "late" || kind === "overtime") s.present++;
    if (kind === "half_day") {
      s.halfDay++;
      if (rec?.leaveType) s.leave += 0.5;
    }
    if (kind === "absent") s.absent++;
    if (kind === "leave") s.leave++;
    if (rec && rec.lateMinutes > 0) s.late++;
    if (rec) s.overtimeMinutes += rec.overtimeMinutes;
  }
  const working = s.present + s.halfDay + s.absent + Math.ceil(s.leave);
  return { ...s, percent: working ? Math.round(((s.present + s.halfDay * 0.5) / working) * 100) : 0 };
}

/* ---------- leave ---------- */

/** Working days a leave covers: week offs and holidays don't count; a half day counts 0.5. */
export function leaveDays(from: string, to: string, halfDay: boolean, cal: Pick<Calendar, "weekOff" | "holidays">): number {
  const days = workingDays(from, to, cal);
  if (halfDay) return days.length ? 0.5 : 0;
  return days.length;
}

export function workingDays(from: string, to: string, cal: Pick<Calendar, "weekOff" | "holidays">): string[] {
  return daysBetween(from, to).filter((d) => !cal.holidays.has(d) && !cal.weekOff.includes(weekday(d)));
}

/** Leave taken per type from recorded days (a half day of leave counts 0.5). */
export function leaveUsed(records: Iterable<Pick<DayRecord, "status" | "leaveType">>): Record<LeaveType, number> {
  const used: Record<LeaveType, number> = { casual: 0, sick: 0, earned: 0, unpaid: 0 };
  for (const r of records) {
    if (!r.leaveType) continue;
    if (r.status === "leave") used[r.leaveType] += 1;
    else if (r.status === "half_day") used[r.leaveType] += 0.5;
  }
  return used;
}

/* ---------- location ---------- */

/** Great-circle distance in metres. */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export function distanceLabel(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`;
}
