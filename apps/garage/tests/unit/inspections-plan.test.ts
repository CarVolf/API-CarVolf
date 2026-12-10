import { describe, expect, it } from "vitest";
import { planJobSheet, planSummary, type PlanPart } from "@bms-carvolf/core/features/inspections/plan";
import { saveInspectionSchema } from "@bms-carvolf/core/features/inspections/schemas";
import { rwrSchema, checkInSchema } from "@bms-carvolf/core/features/check-in/schemas";

const pads: PlanPart = { id: "p1", name: "Brake pads — front", partNumber: "BP-1", unit: "set", sellingPrice: 1450_00, taxRate: 2800 };
const parts = new Map([[pads.id, pads]]);

describe("planJobSheet", () => {
  it("makes tasks for actioned items, skips no-action and monitor, merges the same part", () => {
    const plan = planJobSheet(
      [
        { component: "Front Brake Pads", action: "replace", partId: "p1" },
        { component: "Engine Oil", action: "top_up", partId: null },
        { component: "Wipers & Washers", action: "monitor", partId: null },
        { component: "Horn", action: "no_action", partId: null },
        { component: "Rear Brake Pads / Shoes", action: "replace", partId: "p1" },
        { component: "Battery", action: "clean_treat", partId: "p1" },
        { component: "Headlights", action: null, partId: null },
      ],
      parts,
    );
    expect(plan.tasks.map((t) => t.title)).toEqual(["Replace · Front Brake Pads", "Top Up · Engine Oil", "Replace · Rear Brake Pads / Shoes", "Clean / Treat · Battery"]);
    expect(plan.tasks.map((t) => t.itemIndex)).toEqual([0, 1, 4, 5]);
    expect(plan.parts).toEqual([{ partId: "p1", name: pads.name, partNumber: "BP-1", unit: "set", quantity: "2", unitPrice: 1450_00, taxRate: 2800 }]);
    expect(planSummary(plan)).toBe("4 tasks · 1 part");
  });

  it("a Replace item without a part is a task only", () => {
    const plan = planJobSheet([{ component: "Cabin Filter", action: "replace", partId: null }], parts);
    expect(planSummary(plan)).toBe("1 task · 0 parts");
  });
});

describe("schemas", () => {
  it("rejects unknown sections, conditions and actions", () => {
    const bad = saveInspectionSchema.safeParse({ items: [{ section: "boot", component: "Spare", result: "ok", condition: "shiny", action: "paint" }] });
    expect(bad.success).toBe(false);
    const ok = saveInspectionSchema.parse({ items: [{ section: "custom", component: " Roof Rails ", result: null, remarks: "" }] });
    expect(ok.items[0]).toMatchObject({ component: "Roof Rails", result: null, condition: null, action: null, partId: null, remarks: null });
  });

  it("needs a note for RWR reason Other", () => {
    expect(rwrSchema.safeParse({ reason: "other", note: " " }).success).toBe(false);
    expect(rwrSchema.safeParse({ reason: "cost_too_high" }).success).toBe(true);
  });

  it("parses the odometer with commas and requires a complaint", () => {
    const base = { vehicleId: "0196a1b2-0000-7000-8000-000000000001", source: "walk_in", complaint: "Brake noise" };
    expect(checkInSchema.parse({ ...base, odometerIn: "45,210" }).odometerIn).toBe(45210);
    expect(checkInSchema.safeParse({ ...base, odometerIn: "abc" }).success).toBe(false);
    expect(checkInSchema.safeParse({ ...base, odometerIn: "100", complaint: "  " }).success).toBe(false);
  });
});
