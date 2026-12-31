import { DAY_CODES, dayIST, monthParam } from "@bms-carvolf/core/features/attendance/rules";
import { monthRegister } from "@bms-carvolf/core/features/attendance/register";
import { exportCsv, param } from "@bms-carvolf/core/server/export";
import { surfaceRoute } from "@bms-carvolf/core/server/surface";

/**
 * GET /attendance/register/export?month=2026-12: the monthly register as on screen, one code per
 * day (P, L, OT, HD, A, LV, WO, H; blank for days not marked yet) and the month's totals.
 */
function get(request: Request) {
  return exportCsv({
    module: "attendance",
    request,
    filename: (ctx) => `attendance-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const month = monthParam(param(sp, "month"), dayIST(new Date()));
      const { header, rows } = await monthRegister(ctx.garage.id, month);
      return {
        header: ["Employee Code", "Name", "Role", ...header.map((d) => d.day), "Present", "Absent", "Leave", "Half Day", "Late", "Overtime Hours", "Attendance %"],
        rows: rows.map((r) => [
          r.employeeCode,
          r.name,
          r.role,
          ...r.cells.map((c) => (c.kind === "open" || c.kind === "not_employed" ? "" : DAY_CODES[c.kind])),
          r.summary.present,
          r.summary.absent,
          r.summary.leave,
          r.summary.halfDay,
          r.summary.late,
          (r.summary.overtimeMinutes / 60).toFixed(1),
          r.summary.percent,
        ]),
        audit: { entityType: "staff_attendance", summary: `Exported the attendance register for ${month} (${rows.length} staff)` },
      };
    },
  });
}

export const GET = surfaceRoute(get);
