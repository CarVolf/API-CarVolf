import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/layout/print-button";
import { publicVehicleUrl, qrSvg } from "@/features/vehicles/qr";
import { getVehicle } from "@/features/vehicles/queries";
import { vehicleTitle } from "@/features/vehicles/schemas";
import { formatDate } from "@/lib/format";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "QR Sticker" };

// The sticker is a physical label: always black on white, 600 × 300 px (6.25 × 3.125 in at 96 dpi).
const PRINT_CSS = `
@page { size: 6.25in 3.125in; margin: 0; }
@media print {
  body * { visibility: hidden !important; }
  #vehicle-sticker, #vehicle-sticker * { visibility: visible !important; }
  #vehicle-sticker { position: fixed; left: 0; top: 0; margin: 0; border: 0 !important; border-radius: 0 !important; }
}
#vehicle-sticker { background: #fff; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

export default async function VehicleStickerPage({ params }: PageProps<"/vehicles/[id]/sticker">) {
  await requireModule("vehicles");
  const { id } = await params;
  const data = await getVehicle(id);
  if (!data) notFound();
  const v = data.vehicle;
  const url = publicVehicleUrl(v.qrToken);
  const svg = await qrSvg(url);

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageHeader
        title="QR Sticker"
        description={`${v.registrationNo} · ${vehicleTitle(v)}. Print at 100% scale on a 600 × 300 px label.`}
        actions={
          <>
            <Button variant="secondary" render={<Link href={`/vehicles/${v.id}`} />} nativeButton={false}>
              <ArrowLeft />
              Back to Vehicle
            </Button>
            <PrintButton label="Print Sticker" />
          </>
        }
      />
      <div className="relative overflow-x-auto">
        <div
          id="vehicle-sticker"
          className="flex shrink-0 items-center gap-6 rounded-card hairline border-ui-border-base p-6"
          style={{ width: 600, height: 300 }}
        >
          <div className="flex h-full min-w-0 flex-1 flex-col justify-between">
            <Logo className="w-40" />
            <div>
              <p className="font-mono text-[28px] leading-tight font-semibold tracking-wide">{v.registrationNo}</p>
              <p className="mt-1 text-sm">{vehicleTitle(v)}</p>
            </div>
            <div className="text-sm">
              <p className="font-medium">Scan to view service history</p>
              <p className="mt-0.5">Next service: {v.nextServiceDue ? formatDate(v.nextServiceDue) : "Ask your garage"}</p>
            </div>
          </div>
          {/* Server-generated SVG from the qrcode library; contains only the encoded URL. */}
          <div className="size-[220px] shrink-0 [&>svg]:size-full" aria-label={`QR code for ${url}`} role="img" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      </div>
      <p className="mt-3 txt-compact-small text-ui-fg-muted">
        Opens <span className="font-mono">{url}</span>
      </p>
    </>
  );
}
