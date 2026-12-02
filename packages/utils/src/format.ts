// Indian formats: ₹1,23,456.00 · 12 Jan 2027 · 42,310 km.
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const int = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const formatINR = (amount: number) => inr.format(amount);
/** ₹4,999 for whole rupees, ₹4,999.50 otherwise (catalogue lists). Takes paise. */
export const formatPricePaise = (paise: number) => (paise % 100 === 0 ? `₹${(paise / 100).toLocaleString("en-IN")}` : inr.format(paise / 100));
export const formatNumber = (value: number) => int.format(value);
export const formatDate = (value: Date | string | number) => date.format(new Date(value));
export const formatKm = (km: number) => `${int.format(km)} km`;

const relative = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });

/** "today", "3 days ago", "2 months ago"; falls back to the date beyond a year. */
export function formatRelativeDate(value: Date | string | number, now = new Date()): string {
  const d = new Date(value);
  const days = Math.round((d.getTime() - now.getTime()) / 864e5);
  if (Math.abs(days) < 1) return "today";
  if (Math.abs(days) < 30) return relative.format(days, "day");
  if (Math.abs(days) < 365) return relative.format(Math.round(days / 30), "month");
  return formatDate(d);
}

const dateOnlyIST = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** "12 Jan 2027, 4:05 pm" in India time, whatever the server's zone. */
export function formatDateTime(value: Date | string | number): string {
  return dateTime.format(new Date(value));
}

/** "just now", "12 min ago", "3 hr ago", then "yesterday", "4 days ago"… */
export function formatAgo(value: Date | string | number, now: Date): string {
  const mins = Math.floor((now.getTime() - new Date(value).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} hr ago`;
  const days = Math.floor(mins / (24 * 60));
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return dateOnlyIST.format(new Date(value));
}


/** Minutes as "45 min", "2 hr 10 min", "3 d 4 hr". */
export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${Math.floor(m / 60)} hr`;
  const d = Math.floor(m / (24 * 60));
  const h = Math.floor((m % (24 * 60)) / 60);
  return h ? `${d} d ${h} hr` : `${d} d`;
}
