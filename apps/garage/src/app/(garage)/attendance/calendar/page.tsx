import { connection } from "next/server";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import { Card, CardContent } from "@bms-carvolf/ui/card";
import { DayLegend } from "@/features/attendance/day-badge";
import { MonthCalendar } from "@/features/attendance/month-calendar";
import { MonthSwitcher } from "@/features/attendance/month-switcher";
import { LeaveBalanceCard, MonthSummaryCard } from "@/features/attendance/person-summary";
import { attendanceStaff, calendarFor, leaveBalances } from "@bms-carvolf/core/features/attendance/queries";
import { dayIST, leaveDays, monthLabel, monthParam } from "@bms-carvolf/core/features/attendance/rules";
import { StaffPicker } from "@/features/attendance/staff-picker";
import { attendanceTabs } from "@bms-carvolf/core/features/attendance/tabs";
import { personMonth } from "@/features/attendance/view";
import { can } from "@bms-carvolf/authorization/access";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Staff Calendar" };

export default async function AttendanceCalendarPage({ searchParams }: PageProps<"/attendance/calendar">) {
  const ctx = await requireModule("attendance");
  await connection(); // "today" and late/absent days are relative to now
  const sp = await searchParams;
  const today = dayIST(new Date());
  const month = monthParam(sp.month, today);
  const people = await attendanceStaff(ctx.garage.id);
  const person = people.find((p) => p.id === sp.staff) ?? people[0];
  const tabs = <PageTabs tabs={attendanceTabs(ctx.access)} label="Attendance sections" />;

  if (!person) {
    return (
      <>
        <PageHeader title="Attendance" />
        {tabs}
        <Card>
          <EmptyState icon={Users} title="No active staff yet." description="Add staff in Staff Management to keep their attendance." />
        </Card>
      </>
    );
  }

  const data = await personMonth(ctx.garage.id, person, month);
  const year = Number(month.slice(0, 4));
  const yearCal = await calendarFor(ctx.garage.id, data.settings, today, `${year}-01-01`, `${year}-12-31`);
  const balances = await leaveBalances(ctx.garage.id, person.id, year, data.settings, (r) => leaveDays(r.fromDay, r.toDay, r.halfDay, yearCal));
  const canMark = can(ctx.access, "attendance", "create");

  return (
    <>
      <PageHeader title="Attendance" description={`${person.name} · ${person.roleName ?? "Staff"} · ${data.shift.label}`} />
      {tabs}
      <TabsRow
        filters={
          <>
            <StaffPicker value={person.id} options={people.map((p) => ({ value: p.id, label: `${p.name} · ${p.employeeCode}` }))} />
            <MonthSwitcher month={month} path="/attendance/calendar" params={{ staff: person.id }} />
          </>
        }
      >
        {canMark && <p className="mr-auto text-sm text-muted-foreground">Choose a day to mark or correct it.</p>}
      </TabsRow>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <h2 className="text-base font-semibold">{monthLabel(month)}</h2>
            <MonthCalendar cells={data.cells} offset={data.offset} mark={canMark ? { edit: can(ctx.access, "attendance", "edit"), delete: can(ctx.access, "attendance", "delete") } : undefined} />
            <DayLegend />
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <MonthSummaryCard summary={data.summary} title={`${monthLabel(month)} Summary`} />
          <LeaveBalanceCard balances={balances} year={year} />
        </div>
      </div>
    </>
  );
}
