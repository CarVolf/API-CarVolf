import { describe, expect, it } from "vitest";
import { repairTimes } from "@bms-carvolf/core/features/job-sheets/repair-time";

const now = new Date("2026-12-07T12:00:00+05:30");
const base = { createdAt: "2026-12-07T09:00:00+05:30", completedAt: null, closedWithoutWork: false, readyAt: null, deliveredAt: null, stage: "in_service", now };

describe("repairTimes", () => {
  it("measures creation to completion and RTD to delivery once both ends exist", () => {
    const r = repairTimes({
      ...base,
      completedAt: "2026-12-07T11:10:00+05:30",
      readyAt: "2026-12-07T11:15:00+05:30",
      deliveredAt: "2026-12-07T11:55:00+05:30",
      stage: "delivered",
    });
    expect(r.repair).toMatchObject({ minutes: 130, running: false });
    expect(r.handover).toMatchObject({ minutes: 40, running: false });
  });

  it("runs the repair span to now while work is open, and has no handover before RTD", () => {
    const r = repairTimes(base);
    expect(r.repair).toMatchObject({ minutes: 180, running: true, to: null });
    expect(r.handover).toBeNull();
  });

  it("runs the handover span to now while the vehicle waits at Ready for Delivery", () => {
    const r = repairTimes({ ...base, completedAt: "2026-12-07T10:00:00+05:30", readyAt: "2026-12-07T10:00:00+05:30", stage: "ready_for_delivery" });
    expect(r.repair).toMatchObject({ minutes: 60, running: false });
    expect(r.handover).toMatchObject({ minutes: 120, running: true });
  });

  it("has no repair span for a card closed without the work (RWR or cancelled)", () => {
    expect(repairTimes({ ...base, closedWithoutWork: true }).repair).toBeNull();
  });

  it("has no handover span once the visit has left Ready for Delivery (reopened, or RWR at delivery)", () => {
    const ready = { ...base, completedAt: null, readyAt: "2026-12-07T10:00:00+05:30" };
    expect(repairTimes({ ...ready, stage: "in_service" }).handover).toBeNull();
    expect(repairTimes({ ...ready, stage: "rwr" }).handover).toBeNull();
    // Reopened and running again: the repair span runs to now from creation.
    expect(repairTimes({ ...ready, stage: "in_service" }).repair).toMatchObject({ minutes: 180, running: true });
  });

  it("never returns a negative span", () => {
    expect(repairTimes({ ...base, completedAt: "2026-12-07T08:00:00+05:30" }).repair?.minutes).toBe(0);
  });
});
