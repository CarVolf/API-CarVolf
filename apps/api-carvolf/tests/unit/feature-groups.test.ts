import { describe, expect, it } from "vitest";
import { MODULE_GROUPS, MODULES } from "@bms-carvolf/config/modules";
import { byGroup, moduleGroup } from "@/app/api/console/v1/features/module-group";

describe("console features: module groups", () => {
  it("names each module's side menu group", () => {
    expect(moduleGroup("invoices")).toEqual({ group: "finance", groupLabel: "Finance" });
    expect(moduleGroup("job_sheets")).toEqual({ group: "service", groupLabel: "Service Operations" });
    for (const m of MODULES) expect(MODULE_GROUPS.map((g) => g.key)).toContain(moduleGroup(m.key).group);
  });

  it("orders modules by the web's groups and keeps each group's own order", () => {
    const rows = ["staff", "invoices", "check_in", "payments", "vehicles", "estimates"].map((key) => ({ key }));
    expect(byGroup(rows).map((r) => r.key)).toEqual(["vehicles", "check_in", "estimates", "invoices", "payments", "staff"]);
  });
});
