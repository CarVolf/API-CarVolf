import { describe, expect, it } from "vitest";
import { createServiceOrderSchema } from "@bms-carvolf/core/features/job-sheets/create-schema";
import { estimateSchema } from "@bms-carvolf/core/features/estimates/schemas";
import { invoiceSchema } from "@bms-carvolf/core/features/invoices/schemas";

/*
 * The bodies the app sends (CarVolf-BMS App, shared/.../api/CreateModels.kt), field for field, against the web's
 * own schemas, after the routes' defaults and forced fields. A shape mismatch fails here, not on a phone.
 */
const UUID = (n: number) => `0190a3f0-0000-7000-8000-00000000000${n}`;

describe("app bodies pass the web's create schemas", () => {
  it("Create Job Card, with nothing optional filled in", () => {
    const app = { vehicleId: UUID(1), odometerIn: "45210", fuelIn: "", source: "walk_in", complaint: "", advisorStaffId: UUID(2), engineerStaffId: "", expectedDate: "", allowSecondOpenJob: false };
    const route = { ...app, services: [], parts: [], charges: [], discountMode: "amount", discountValue: "", withGst: true, notes: "" };
    expect(createServiceOrderSchema.safeParse(route).success).toBe(true);
  });

  it("Create Job Card, with every field", () => {
    const route = {
      vehicleId: UUID(1), odometerIn: "45210", fuelIn: "half", source: "appointment", complaint: "Brake noise\nAC not cooling", advisorStaffId: UUID(2),
      engineerStaffId: UUID(3), expectedDate: "2027-01-05", allowSecondOpenJob: true,
      services: [], parts: [], charges: [], discountMode: "amount", discountValue: "", withGst: true, notes: "",
    };
    const parsed = createServiceOrderSchema.safeParse(route);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.odometerIn).toBe(45210);
  });

  it("Create Estimate with a catalogue and a typed service, a catalogue and an outside part, and a charge", () => {
    const app = {
      services: [
        { custom: false, garageServiceId: UUID(4), description: "Brake service", minutes: "45", unitPrice: "1200", taxRate: "1800" },
        { custom: true, garageServiceId: "", description: "Wheel alignment", minutes: "", unitPrice: "600.50", taxRate: "1800" },
      ],
      parts: [
        { partId: UUID(5), description: "Brake pads", quantity: "2", unitPrice: "1450", taxRate: "2800" },
        { partId: "", description: "Wiper blade", quantity: "1.5", unitPrice: "300", taxRate: "1800" },
      ],
      charges: [{ kind: "other", description: "Towing", unitPrice: "1500", taxRate: "0" }],
      discountMode: "percent", discountValue: "10", withGst: true, notes: "", intent: "send",
    };
    const parsed = estimateSchema.safeParse(app);
    expect(parsed.error?.issues ?? []).toEqual([]);
  });

  it("Create Counter Sale with every line kind", () => {
    const line = (kind: string, extra: object) => ({ kind, custom: true, garageServiceId: "", partId: "", description: "Item", hsnSac: "", quantity: "1", unit: "nos", unitPrice: "100", discount: "", taxRate: "1800", ...extra });
    const app = {
      customerId: UUID(6), vehicleId: "", customerGstin: "", placeOfSupplyStateId: UUID(7), withGst: true,
      lines: [line("service", { custom: false, garageServiceId: UUID(4), hsnSac: "998714" }), line("part", { custom: false, partId: UUID(5), hsnSac: "8708" }), line("labour", { description: "Fitting" }), line("other", { description: "Disposal" })],
      dueDate: "", notes: "", terms: "Payment due on delivery.", intent: "draft",
    };
    const parsed = invoiceSchema.safeParse({ ...app, jobInvoice: false });
    expect(parsed.error?.issues ?? []).toEqual([]);
  });
});
