import "server-only";
import type { ListParams } from "../../lib/list-params";
import type { GarageContext } from "../../server/auth/session";
import { listStaff, type StaffListFilters } from "./queries";

/*
 * /api/v1/staff: the web's Staff list for the mobile app, built on the web's own listStaff
 * (garage-scoped; the route checks staff/view). Work details only: no email, address, salary or documents.
 */

/** The list's status filter; anything else means everyone who isn't deleted. */
export function staffFilters(input: { status?: unknown }): StaffListFilters {
  return { status: input.status === "active" || input.status === "disabled" ? input.status : undefined };
}

export async function staffPage(ctx: GarageContext, params: ListParams, filters: StaffListFilters) {
  const { rows, total } = await listStaff(params, filters, ctx);
  return {
    rows: rows.map((s) => ({
      id: s.id,
      name: s.name,
      employeeCode: s.employeeCode,
      roleName: s.roleName,
      designation: s.designation,
      department: s.department,
      phone: s.phone,
      branches: s.branches,
      status: s.status,
    })),
    total,
    page: params.page,
    size: params.size,
  };
}
