import { reminderStatus, type TagColor } from "../../config/status";

/**
 * Reminder status for a vehicle document date (insurance, PUC, RC, warranty, next service).
 * Dates are calendar dates ("2027-01-12"); "today" is the date in India so a reminder flips at
 * local midnight, not UTC midnight.
 */
export const DUE_SOON_DAYS = 30;

export type ReminderTag = { label: string; color: TagColor; days: number | null };

export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!) / 864e5;
}

/** Whole days from `today` to `date` (negative when past). */
export function daysUntil(date: string, today: string = todayInIndia()): number {
  return Math.round(dayNumber(date) - dayNumber(today));
}

export function reminderTag(date: string | null | undefined, today: string = todayInIndia()): ReminderTag {
  if (!date) return { ...reminderStatus.not_set, days: null };
  const days = daysUntil(date, today);
  if (days < 0) return { ...reminderStatus.expired, days };
  if (days === 0) return { label: "Due Today", color: reminderStatus.due.color, days };
  if (days <= DUE_SOON_DAYS) return { label: `Due in ${days} ${days === 1 ? "day" : "days"}`, color: reminderStatus.due.color, days };
  return { ...reminderStatus.ok, days };
}
