import { describe, expect, it } from "vitest";
import { MODULES } from "@/config/modules";
import { activeNavKey, buildNav, sectionTabs } from "@/config/navigation";

const only = (...keys: string[]) => MODULES.filter((m) => keys.includes(m.key));

describe("Service Orders section", () => {
  it("puts Payments inside the section, between the order and delivery", () => {
    const tabs = sectionTabs("service_order", only("job_sheets", "payments", "delivery", "completed"));
    expect(tabs.map((t) => t.label)).toEqual(["Service Orders", "Payments", "Vehicle Delivery", "Completed Services"]);
    expect(tabs[1]!.href).toBe("/job-sheets/payments");
  });

  it("lights Service Orders, not Finance, on the Payments step", () => {
    const items = buildNav(only("job_sheets", "payments", "invoices")).flatMap((s) => s.items);
    expect(activeNavKey(items, "/job-sheets/payments")).toBe("service_order");
    expect(activeNavKey(items, "/payments")).toBe("billing");
  });

  it("shows the section to someone who can only take payments, linking to Payments", () => {
    const entry = buildNav(only("payments", "invoices")).flatMap((s) => s.items).find((i) => i.key === "service_order");
    expect(entry?.href).toBe("/job-sheets/payments");
  });

  it("hides Payments from people without the payments module", () => {
    expect(sectionTabs("service_order", only("job_sheets", "delivery")).map((t) => t.label)).not.toContain("Payments");
  });
});
