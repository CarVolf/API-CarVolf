import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import { FUEL_LEVELS } from "@/config/checklists";
import { gateScanPath } from "@/features/delivery/otp";
import { getGatePassForPrint } from "@/features/delivery/queries";
import { ID_PROOF_LABELS, RELATION_LABELS } from "@/features/delivery/schemas";
import { qrSvg } from "@/features/vehicles/qr";
import { env } from "@/env";
import { formatDateTime, formatKm } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Gate Pass" };

// A 4 × 6 in label, always black on white. Only the pass prints.
const PRINT_CSS = `
@page { size: 4in 6in; margin: 0; }
@media print {
  body * { visibility: hidden !important; }
  #gate-pass, #gate-pass * { visibility: visible !important; }
  #gate-pass { position: fixed; left: 0; top: 0; margin: 0; border: 0 !important; border-radius: 0 !important; }
}
#gate-pass { width: 4in; height: 6in; background: #fff; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 11px; line-height: 1.4; }
#gate-pass .muted { color: #555; }
#gate-pass .rule { border-top: 1px solid #cfcfcf; }
#gate-pass .sign { border-top: 1px solid #999; }
#gate-pass .label { color: #555; font-size: 9px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
`;

export default async function GatePassPrintPage({ params }: PageProps<"/delivery/[jobId]/gate-pass">) {
  const ctx = await requireModule("delivery");
  const { jobId } = await params;
  const data = await getGatePassForPrint(ctx, jobId);
  if (!data) notFound();
  const { pass, job, letterhead: lh } = data;
  const url = new URL(gateScanPath(data.scanToken), env.BETTER_AUTH_URL).toString();
  const svg = await qrSvg(url);
  const { address, phone } = lh.issuer;

  const rows: [string, React.ReactNode][] = [
    ["Receiver", `${pass.receiverName} · ${RELATION_LABELS[pass.relation]}`],
    ["Mobile", formatMobile(pass.receiverPhone)],
    ["ID", <>{ID_PROOF_LABELS[pass.idProofType]}{pass.idProofLast4 ? <> ending <span className="font-mono">{pass.idProofLast4}</span></> : null}</>],
    ["Odometer Out", pass.odometerOut != null ? formatKm(pass.odometerOut) : "—"],
    ["Fuel Out", pass.fuelOut ? FUEL_LEVELS[pass.fuelOut] : "—"],
  ];

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageHeader
        title={`Print ${pass.number}`}
        description="4 × 6 in gate pass. Print at 100% scale; the gate scans the QR or asks for the OTP."
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/delivery/${job.id}`} />}>
              <ArrowLeft />
              Back to Delivery
            </Button>
            <PrintButton label="Print Gate Pass" />
          </>
        }
      />
      {pass.verifiedAt && (
        <p className="mb-3 rounded-inner bg-ui-bg-component px-3 py-2 txt-compact-small text-ui-fg-subtle">
          This pass was used at the gate on {formatDateTime(pass.verifiedAt)}. A reprint can&apos;t release the vehicle again.
        </p>
      )}
      <div tabIndex={0} role="region" aria-label={`Gate pass ${pass.number}, scrollable`} className="relative overflow-x-auto rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ui-border-interactive">
        <article id="gate-pass" data-print-document aria-label={`Gate pass ${pass.number}`} className="flex shrink-0 flex-col rounded-card hairline border-ui-border-base p-[0.25in]">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Logo className="w-24" />
              <p className="mt-1.5 text-[12px] font-semibold">{[lh.issuer.legalName ?? lh.issuer.name, lh.branchName].filter(Boolean).join(" · ")}</p>
              {address && <p className="muted">{address}</p>}
              {phone && <p className="muted">Phone {formatMobile(phone)}</p>}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[15px] font-semibold">Gate Pass</p>
              <p className="font-mono text-[12px]">{pass.number}</p>
              <p className="muted mt-0.5">
                Job ID <span className="font-mono">{job.jobNumber}</span>
              </p>
            </div>
          </header>

          <section className="rule mt-3 pt-2">
            <p className="label">Vehicle</p>
            <p className="font-mono text-[20px] leading-tight font-semibold tracking-wide">{job.vehicle.registrationNo}</p>
            <p>
              {[job.vehicle.make, job.vehicle.model, job.vehicle.variant].filter(Boolean).join(" ")} · {job.customer.name}
            </p>
          </section>

          <section className="rule mt-3 pt-2">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="muted">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {pass.remarks && <p className="mt-1">{pass.remarks}</p>}
          </section>

          <section className="rule mt-3 flex flex-1 items-center gap-3 pt-3">
            {/* Server-generated SVG from the qrcode library; encodes only the gate URL. */}
            <div className="size-[1.6in] shrink-0 [&>svg]:size-full" role="img" aria-label="QR code to verify this pass at the gate" dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="min-w-0">
              <p className="font-semibold">Scan at the gate</p>
              <p className="muted mt-1">Issued {formatDateTime(pass.createdAt)}</p>
              <p className="muted">OTP valid until {formatDateTime(pass.otpExpiresAt)}</p>
              <p className="muted">Pass valid until the vehicle leaves or a new pass is issued.</p>
            </div>
          </section>

          <footer className="rule mt-3 pt-2">
            <p className="muted">Security matches the registration plate and the receiver&apos;s ID before release.</p>
            <div className="mt-4 flex justify-between gap-4">
              <p className="muted sign flex-1 pt-1">Receiver</p>
              <p className="muted sign flex-1 pt-1">Security</p>
            </div>
          </footer>
        </article>
      </div>
    </>
  );
}
