import { leaveStatus } from "@/config/status";
import { LEAVE_FILTERS, listLeaveRequests, type LeaveFilter } from "@/features/attendance/queries";
import { leaveDays } from "@/features/attendance/rules";
import { LEAVE_TYPE_LABELS } from "@/features/attendance/settings";
import { calendarFor, getAttendanceSettings } from "@/features/attendance/queries";
import { dayIST } from "@/features/attendance/rules";
import { exportCsv, isoDateIST, param, yesNo } from "@/server/export";

/** GET /attendance/leave/export?tab=pending: leave requests for the status tab on screen. */
export function GET(request: Request) {
  return exportCsv({
    module: "attendance",
    request,
    filename: (ctx) => `leave-${ctx.garage.code}`,
    build: async (ctx, sp) => {
      const tab = param(sp, "tab");
      const status: LeaveFilter = (LEAVE_FILTERS as readonly string[]).includes(tab ?? "") ? (tab as LeaveFilter) : "pending";
      const rows = await listLeaveRequests(ctx.garage.id, { status, limit: 5000 });
      const settings = await getAttendanceSettings(ctx.garage.id);
      const from = rows.reduce((m, r) => (r.fromDay < m ? r.fromDay : m), "9999-12-31");
      const to = rows.reduce((m, r) => (r.toDay > m ? r.toDay : m), "0000-01-01");
      const cal = await calendarFor(ctx.garage.id, settings, dayIST(new Date()), from, to);
      return {
        header: ["Employee Code", "Name", "Type", "From", "To", "Half Day", "Days", "Reason", "Status", "Applied"],
        rows: rows.map((r) => [
          r.employeeCode,
          r.staffName,
          LEAVE_TYPE_LABELS[r.type],
          r.fromDay,
          r.toDay,
          yesNo(r.halfDay),
          leaveDays(r.fromDay, r.toDay, r.halfDay, cal),
          r.reason,
          leaveStatus[r.status].label,
          isoDateIST(r.createdAt),
        ]),
        audit: { entityType: "leave_request", summary: `Exported ${rows.length} leave request${rows.length === 1 ? "" : "s"} (${status})` },
      };
    },
  });
}
