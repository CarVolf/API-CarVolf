import type { Option } from "@/components/forms/fields";

/** "13:30" -> "1:30 PM". Returns the input unchanged if it isn't "HH:mm". */
export function formatTime12h(value: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) return value;
  const h = Number(m[1]);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${suffix}`;
}

/** Every 30 minutes from 00:00 to 23:30; values stay 24-hour "HH:mm" strings. */
export const TIME_SLOTS: Option[] = Array.from({ length: 48 }, (_, i) => {
  const value = `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`;
  return { value, label: formatTime12h(value) };
});

/**
 * Slot options for a time select. A saved value that isn't on a half-hour (e.g. "09:15" from
 * before slots existed) is kept as an extra option so it still shows and saves unchanged.
 */
export function timeSlotOptions(current?: string | null): Option[] {
  if (!current || !/^\d{2}:\d{2}$/.test(current) || TIME_SLOTS.some((o) => o.value === current)) return TIME_SLOTS;
  return [...TIME_SLOTS, { value: current, label: formatTime12h(current) }].sort((a, b) => a.value.localeCompare(b.value));
}
