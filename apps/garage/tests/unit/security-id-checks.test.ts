import { describe, expect, it } from "vitest";
import { GONE_RESULT, isUuid } from "@bms-carvolf/core/lib/validation";

/*
 * Actions that take a record id refuse a malformed one before any query (finding F-16): no Postgres
 * cast error (a 500), and the same answer as for a record that doesn't exist.
 */
const BAD = ["not-a-uuid", "1' or '1'='1", "", "00000000-0000-0000-0000-00000000000g"];
const GOOD = "019a3c4e-8f21-7b6d-9c40-5e1f2a3b4c5d";

describe("isUuid", () => {
  it("accepts UUIDs only", () => {
    expect(isUuid(GOOD)).toBe(true);
    for (const v of [...BAD, null, undefined, 42, {}]) expect(isUuid(v)).toBe(false);
  });
});

describe("actions refuse malformed ids before querying", () => {
  const calls: [string, () => Promise<unknown>][] = [];
  const add = (name: string, fn: (bad: string) => Promise<unknown>) => calls.push([name, () => fn(BAD[1]!)]);

  it("every guarded action answers 'no longer exists'", async () => {
    const customers = await import("@bms-carvolf/core/features/customers/actions");
    const settings = await import("@bms-carvolf/core/features/settings/actions");
    const suppliers = await import("@bms-carvolf/core/features/inventory/suppliers/actions");
    const parts = await import("@bms-carvolf/core/features/inventory/parts/actions");
    const staff = await import("@bms-carvolf/core/features/staff/actions");
    const roles = await import("@bms-carvolf/core/features/staff/role-actions");
    const branches = await import("@bms-carvolf/core/features/branches/actions");
    const attendance = await import("@bms-carvolf/core/features/attendance/actions");
    const ratings = await import("@bms-carvolf/core/features/ratings/actions");
    const any = {} as never;
    add("archiveCustomer", (b) => customers.archiveCustomer(b));
    add("updateCustomer", (b) => customers.updateCustomer(b, any));
    add("deleteTaxRate", (b) => settings.deleteTaxRate(b));
    add("saveTaxRate", (b) => settings.saveTaxRate(b, any));
    add("updateSupplier", (b) => suppliers.updateSupplier(b, any));
    add("deleteSupplier", (b) => suppliers.deleteSupplier(b));
    add("updatePart", (b) => parts.updatePart(b, any));
    add("deletePart", (b) => parts.deletePart(b));
    add("setStaffStatus", (b) => staff.setStaffStatus(b, "disabled"));
    add("deleteStaff", (b) => staff.deleteStaff(b));
    add("saveRole", (b) => roles.saveRole(b, any));
    add("deleteRole", (b) => roles.deleteRole(b));
    add("deleteBay", (b) => branches.deleteBay(b));
    add("saveBay (branch)", (b) => branches.saveBay(b, null, any));
    add("saveBay (bay)", (b) => branches.saveBay(GOOD, b, any));
    add("decideLeave", (b) => attendance.decideLeave(b, "approved"));
    add("cancelLeave", (b) => attendance.cancelLeave(b));
    add("removeHoliday", (b) => attendance.removeHoliday(b));
    add("getRatingShare", (b) => ratings.getRatingShare(b));
    add("emailRatingLink", (b) => ratings.emailRatingLink(b));
    for (const [name, call] of calls) expect(await call(), name).toEqual(GONE_RESULT);
  });
});
