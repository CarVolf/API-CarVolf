import { describe, expect, it } from "vitest";
import { MODULE_KEYS, PLAN_MODULE_DEFAULTS } from "@bms-carvolf/config/modules";
import { roleTemplate } from "@bms-carvolf/config/role-templates";
import { collectionsCsv, gstCsv, salesCsv, stockCsv, turnaroundCsv, type CsvHeader } from "@/features/reports/export";
import { canReport, isReportKey, reportQuery, visibleReports } from "@/features/reports/reports";

const access = (key: string, modules: readonly string[] = MODULE_KEYS) => ({ modules: modules as typeof MODULE_KEYS, permissions: roleTemplate(key)!.permissions });
const keys = (key: string, modules?: readonly string[]) => visibleReports(access(key, modules)).map((r) => r.key);

describe("report access", () => {
  it("shows each role the reports whose source module it can view", () => {
    expect(keys("garage_admin")).toEqual(["sales", "collections", "gst", "stock", "turnaround"]);
    expect(keys("accountant")).toEqual(["sales", "collections", "gst", "stock"]); // no Job Cards view
    expect(keys("technician")).toEqual([]); // no Reports right
    expect(keys("store_keeper")).toEqual([]);
  });

  it("needs Reports · Export to download", () => {
    expect(canReport(access("garage_admin"), "sales", "export")).toBe(true);
    expect(canReport(access("accountant"), "gst", "export")).toBe(true);
    expect(canReport(access("service_advisor"), "sales", "view")).toBe(true);
    expect(canReport(access("service_advisor"), "sales", "export")).toBe(false);
  });

  it("is off on plans without the reports module", () => {
    expect(keys("garage_admin", PLAN_MODULE_DEFAULTS.free)).toEqual([]);
    expect(keys("garage_admin", PLAN_MODULE_DEFAULTS.professional)).toHaveLength(5);
  });

  it("accepts only known report keys", () => {
    expect(isReportKey("gst")).toBe(true);
    expect(isReportKey("../invoices")).toBe(false);
    expect(isReportKey(undefined)).toBe(false);
  });

  it("keeps non-default filters in links, and drops the period for stock", () => {
    expect(reportQuery({ period: "month", branch: "b1" }, "b1")).toBe("");
    expect(reportQuery({ period: "year", branch: "all" }, "b1")).toBe("period=year&branch=all");
    expect(reportQuery({ period: "year", branch: "b1" }, "b1", false)).toBe("");
  });
});

describe("report CSVs", () => {
  const h: CsvHeader = { report: "Sales", garage: "=Garage", branch: "Baner", period: "This Month", from: "2026-11-01", to: "2026-11-30", generated: "14 Nov 2026" };

  it("writes rupees as plain numbers and escapes formula-like text", () => {
    const csv = salesCsv(h, {
      totals: { invoices: 1, taxInvoices: 1, memos: 0, services: 1000_00, parts: 0, other: 0, discount: 0, taxable: 1000_00, tax: 180_00, total: 1180_00 },
      days: [{ date: "2026-11-10", invoices: 1, services: 1000_00, parts: 0, other: 0, discount: 0, taxable: 1000_00, tax: 180_00, total: 1180_00 }],
    });
    expect(csv).toContain("Garage,'=Garage\r\n");
    expect(csv).toContain("2026-11-10,1,1000.00,0.00,0.00,0.00,1000.00,180.00,1180.00\r\n");
    expect(csv).toContain("Total,1,1000.00,");
  });

  it("labels methods, rates, supply types, missing codes and costs", () => {
    expect(collectionsCsv(h, { totals: { payments: 1, amount: 500_00 }, byMethod: [{ method: "bank_transfer", payments: 1, amount: 500_00 }], days: [] })).toContain("Bank Transfer,1,500.00");
    const gst = gstCsv(h, {
      totals: { invoices: 1, total: 1180_00, taxable: 1000_00, cgst: 90_00, sgst: 90_00, igst: 0 },
      byRate: [{ rate: 1800, taxable: 1000_00, cgst: 90_00, sgst: 90_00, igst: 0 }],
      bySupply: [{ type: "b2b", invoices: 1, total: 1180_00, taxable: 1000_00, cgst: 90_00, sgst: 90_00, igst: 0 }],
      byHsn: [{ hsn: "", rate: 1800, quantity: "2.500", taxable: 1000_00, cgst: 90_00, sgst: 90_00, igst: 0 }],
    });
    expect(gst).toContain("18%,1000.00,90.00,90.00,0.00,180.00");
    expect(gst).toContain("B2B (buyer GSTIN),1,");
    expect(gst).toContain("Not set,18%,2.500,");
    const stock = stockCsv(h, { totals: { parts: 1, value: 0, uncosted: 1 }, byCategory: [], rows: [{ partId: "p", partNumber: "BLB-H4", name: "Bulb H4", category: "Lighting", unit: "nos", onHand: "4", unitCost: null, value: null }], more: 0 });
    expect(stock).toContain("BLB-H4,Bulb H4,Lighting,nos,4,,\r\n");
    const t = turnaroundCsv(h, { totals: { jobs: 1, avgMinutes: 90, medianMinutes: 90 }, buckets: { d1: 1, d3: 0, d7: 0, more: 0 }, rows: [] }, () => "");
    expect(t).toContain("Average Hours,1.5");
    expect(t).toContain("Within 1 Day,1");
  });
});
