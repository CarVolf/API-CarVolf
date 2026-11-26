import { describe, expect, it } from "vitest";
import { MODULES } from "@/config/modules";
import { featureMenu } from "@/features/platform/features/menu-tree";

const entries = () => featureMenu().flatMap((g) => g.entries);
const entry = (key: string) => entries().find((e) => e.key === key)!;

describe("Garage Features menu", () => {
  it("lists every module exactly once", () => {
    const keys = entries().flatMap((e) => e.options);
    expect([...keys].sort()).toEqual(MODULES.map((m) => m.key).sort());
  });

  it("follows the side menu: categories in order, Job Cards with its pages in tab order", () => {
    expect(featureMenu().map((g) => g.label).slice(0, 2)).toEqual(["Operations", "Service Operations"]);
    expect(entry("records").options).toEqual(["vehicles", "customers"]);
    expect(entry("service_order").options).toEqual(["check_in", "inspections", "job_sheets", "job_services", "qc", "delivery", "completed"]);
  });

  it("keeps Payments under Payments & Invoices and names Purchase Orders on Inventory", () => {
    expect(entry("billing").options).toEqual(["invoices", "payments"]);
    expect(entries().some((e) => e.key === "purchase_orders")).toBe(false);
    expect(entry("inventory").alsoIn).toEqual(["Purchase Orders"]);
  });

  it("gives a module no sidebar item claims its own item in its category", () => {
    const service = featureMenu().find((g) => g.key === "service")!;
    expect(service.entries.map((e) => e.key)).toContain("workshop");
  });
});
