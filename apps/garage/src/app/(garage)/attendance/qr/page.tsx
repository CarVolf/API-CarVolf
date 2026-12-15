import type { Metadata } from "next";
import { printOnlyCss } from "@/components/documents/document";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { getAttendanceSettings } from "@bms-carvolf/core/features/attendance/queries";
import { qrSvg } from "@bms-carvolf/core/features/vehicles/qr";
import { garageAppUrl } from "@bms-carvolf/core/env";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Attendance QR Poster" };

// An A4 poster for the garage entrance: always black on white.
const PRINT_CSS = `
@page { size: A4; margin: 12mm; }
${printOnlyCss("#attendance-poster")}
@media print { #attendance-poster { border: 0 !important; } }
#attendance-poster { background: #fff; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

export default async function AttendanceQrPage() {
  const ctx = await requireModule("attendance", "settings");
  const settings = await getAttendanceSettings(ctx.garage.id);
  if (!settings.qrToken) redirect("/attendance/settings");
  const url = new URL(`/attendance/me?code=${settings.qrToken}`, garageAppUrl()).toString();
  const svg = await qrSvg(url);

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageHeader back="/attendance/settings" title="Attendance QR Poster" description="Print and put it up at the entrance." actions={<PrintButton label="Print Poster" />} />
      <div className="overflow-x-auto">
        <div id="attendance-poster" className="mx-auto flex w-[560px] flex-col items-center gap-6 rounded-xl border border-border p-10 text-center">
          <BrandLogo className="w-40" />
          <div>
            <p className="text-2xl font-semibold">{ctx.garage.name}</p>
            <p className="mt-1 text-lg">Staff Attendance</p>
          </div>
          {/* Server-generated SVG from the qrcode library; contains only the encoded URL. */}
          <div className="size-[320px] [&>svg]:size-full" role="img" aria-label="Attendance QR code" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="text-base">
            <p className="font-medium">Scan with your phone camera to check in or out</p>
            <p className="mt-2">
              Or open My Attendance and enter the code <span className="font-mono text-xl font-semibold tracking-widest">{settings.qrToken}</span>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
