import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { QrCode } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { StatCard } from "@/components/layout/stat-card";
import { Button } from "@bms-carvolf/ui/button";
import { Card } from "@bms-carvolf/ui/card";
import { attendanceTabs } from "@bms-carvolf/core/features/attendance/tabs";
import { TodayBoard } from "@/features/attendance/today-board";
import { todayBoard } from "@/features/attendance/view";
import { can } from "@bms-carvolf/authorization/access";
import { formatDate } from "@bms-carvolf/utils/format";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendanceTodayPage() {
  const ctx = await requireModule("attendance");
  await connection(); // "today" and late/absent days are relative to now
  const { rows, counts, today } = await todayBoard(ctx.garage.id);
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" }).format(new Date(`${today}T00:00:00Z`));

  return (
    <>
      <PageHeader title="Attendance" description={`${weekday}, ${formatDate(today)}`} />
      <PageTabs
        tabs={attendanceTabs(ctx.access)}
        label="Attendance sections"
        actions={
          can(ctx.access, "attendance", "settings") && (
            <Button asChild variant="outline">
              <Link href="/attendance/qr" {...NEW_TAB}>
                <QrCode />
                Garage QR
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Checked In" value={counts.checkedIn} hint={`of ${rows.length} staff`} />
        <StatCard label="Late" value={counts.late} />
        <StatCard label="Not Checked In" value={counts.notIn} />
        <StatCard label="Absent" value={counts.absent} />
        <StatCard label="On Leave" value={counts.onLeave} />
        <StatCard label="Checked Out" value={counts.checkedOut} />
      </div>
      <Card className="gap-0 py-0">
        <TodayBoard
          rows={rows}
          rights={{ create: can(ctx.access, "attendance", "create"), edit: can(ctx.access, "attendance", "edit"), delete: can(ctx.access, "attendance", "delete") }}
        />
      </Card>
    </>
  );
}
