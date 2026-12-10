import { connection } from "next/server";
import type { Metadata } from "next";
import { CalendarOff } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { QueryTabs } from "@/components/layout/query-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Card } from "@bms-carvolf/ui/card";
import { ApplyLeaveButton } from "@/features/attendance/leave-form";
import { LeaveTable } from "@/features/attendance/leave-table";
import { attendanceStaff, LEAVE_FILTERS, leaveCounts, listLeaveRequests, type LeaveFilter } from "@bms-carvolf/core/features/attendance/queries";
import { dayIST } from "@bms-carvolf/core/features/attendance/rules";
import { attendanceTabs } from "@bms-carvolf/core/features/attendance/tabs";
import { leaveTableRows } from "@/features/attendance/view";
import { can } from "@bms-carvolf/authorization/access";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Leave Requests" };

const LABELS: Record<LeaveFilter, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected", all: "All" };
const EMPTY: Record<LeaveFilter, string> = {
  pending: "No leave requests waiting for a decision.",
  approved: "No approved leave yet.",
  rejected: "No rejected leave requests.",
  all: "No leave requests yet. Staff apply from My Attendance.",
};

export default async function AttendanceLeavePage({ searchParams }: PageProps<"/attendance/leave">) {
  const ctx = await requireModule("attendance");
  await connection(); // "today" and late/absent days are relative to now
  const sp = await searchParams;
  const status: LeaveFilter = (LEAVE_FILTERS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as LeaveFilter) : "pending";
  const g = ctx.garage.id;
  const [requests, counts, people] = await Promise.all([listLeaveRequests(g, { status }), leaveCounts(g), attendanceStaff(g)]);
  const rows = await leaveTableRows(g, requests, {
    staffId: ctx.staff.id,
    canEdit: can(ctx.access, "attendance", "edit"),
    canDecideOwn: can(ctx.access, "attendance", "settings"),
  });
  const canCreate = can(ctx.access, "attendance", "create");

  return (
    <>
      <PageHeader title="Attendance" description={counts.pending ? `${counts.pending} leave request${counts.pending === 1 ? "" : "s"} waiting` : "Leave requests"} />
      <PageTabs
        tabs={attendanceTabs(ctx.access)}
        label="Attendance sections"
        actions={
          <>
            <ExportCsvButton href="/attendance/leave/export" params={{ tab: status }} access={ctx.access} module="attendance" iconOnly />
            {canCreate && <ApplyLeaveButton today={dayIST(new Date())} staff={people.map((p) => ({ value: p.id, label: `${p.name} · ${p.employeeCode}` }))} />}
          </>
        }
      />
      <TabsRow>
        <QueryTabs
          param="tab"
          value={status}
          label="Leave status"
          className="mb-0"
          tabs={LEAVE_FILTERS.map((f) => ({ value: f, label: LABELS[f], count: counts[f] }))}
        />
      </TabsRow>
      <Card className="gap-0 py-0">
        {rows.length ? <LeaveTable rows={rows} label="Leave requests" /> : <EmptyState icon={CalendarOff} title={EMPTY[status]} />}
      </Card>
    </>
  );
}
