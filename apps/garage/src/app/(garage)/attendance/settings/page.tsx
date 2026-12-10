import { connection } from "next/server";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { PageTabs } from "@/components/layout/page-tabs";
import { HolidaysCard } from "@/features/attendance/holidays-card";
import { QrCard } from "@/features/attendance/qr-card";
import { getAttendanceSettings, listHolidays } from "@bms-carvolf/core/features/attendance/queries";
import { dayIST } from "@bms-carvolf/core/features/attendance/rules";
import { AttendanceSettingsForm } from "@/features/attendance/settings-form";
import { attendanceTabs } from "@bms-carvolf/core/features/attendance/tabs";
import { requireModule } from "@bms-carvolf/core/server/auth/session";

export const metadata: Metadata = { title: "Attendance Settings" };

export default async function AttendanceSettingsPage() {
  const ctx = await requireModule("attendance", "settings");
  await connection(); // "today" and late/absent days are relative to now
  const today = dayIST(new Date());
  const year = Number(today.slice(0, 4));
  const [settings, holidays] = await Promise.all([getAttendanceSettings(ctx.garage.id), listHolidays(ctx.garage.id, `${year}-01-01`, `${year}-12-31`)]);
  const { qrToken, ...rules } = settings;

  return (
    <>
      <PageHeader title="Attendance" description="Rules, holidays and the garage QR code" />
      <PageTabs tabs={attendanceTabs(ctx.access)} label="Attendance sections" />
      <div className="flex max-w-[720px] flex-col gap-4">
        <QrCard code={qrToken} />
        <AttendanceSettingsForm defaults={{ ...rules, latitude: rules.latitude ?? "", longitude: rules.longitude ?? "" } as never} />
        <HolidaysCard holidays={holidays} year={year} today={today} />
      </div>
    </>
  );
}
