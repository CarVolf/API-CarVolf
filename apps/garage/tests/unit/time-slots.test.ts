import { describe, expect, it } from "vitest";
import { formatTime12h, TIME_SLOTS, timeSlotOptions } from "@/features/settings/time-slots";

describe("time slots", () => {
  it("covers 00:00 to 23:30 in 30-minute steps", () => {
    expect(TIME_SLOTS).toHaveLength(48);
    expect(TIME_SLOTS[0]).toEqual({ value: "00:00", label: "12:00 AM" });
    expect(TIME_SLOTS[1]).toEqual({ value: "00:30", label: "12:30 AM" });
    expect(TIME_SLOTS[18]).toEqual({ value: "09:00", label: "9:00 AM" });
    expect(TIME_SLOTS[24]).toEqual({ value: "12:00", label: "12:00 PM" });
    expect(TIME_SLOTS[47]).toEqual({ value: "23:30", label: "11:30 PM" });
  });

  it("stores values the hours schema accepts", () => {
    for (const o of TIME_SLOTS) expect(o.value).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
  });

  it("formats 24-hour strings in 12-hour form", () => {
    expect(formatTime12h("19:00")).toBe("7:00 PM");
    expect(formatTime12h("07:45")).toBe("7:45 AM");
    expect(formatTime12h("bad")).toBe("bad");
  });

  it("keeps an off-slot saved value as an option, in order", () => {
    expect(timeSlotOptions("09:00")).toBe(TIME_SLOTS);
    expect(timeSlotOptions("")).toBe(TIME_SLOTS);
    const opts = timeSlotOptions("09:15");
    expect(opts).toHaveLength(49);
    const i = opts.findIndex((o) => o.value === "09:15");
    expect(opts[i - 1].value).toBe("09:00");
    expect(opts[i + 1].value).toBe("09:30");
    expect(opts[i].label).toBe("9:15 AM");
  });
});
