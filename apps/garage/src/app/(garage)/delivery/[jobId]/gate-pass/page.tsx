import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";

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
#gate-pass { width: 4in; height: 6in; background: #fff; color: #202020; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 11px; line-height: 1.4; }
#gate-pass .muted { color: #5C6B82; }
#gate-pass .rule { border-top: 0.6px solid #E6E6E6; }
#gate-pass .sign { border-top: 1px solid #0759BD; }
#gate-pass .label { color: #5C6B82; font-size: 9px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; }
#gate-pass .card { background: #F6F8F9; border-radius: 12px; padding: 8px 10px; }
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
  ];

  return (
    <>
      <style>{PRINT_CSS}</style>
      <PageHeader back={`/delivery/${job.id}`}
        title={`Print ${pass.number}`}
        description="4 × 6 in gate pass. Print at 100% scale; the gate scans the QR or asks for the OTP."
        actions={
          <>
            <PrintButton label="Print Gate Pass" />
          </>
        }
      />
      {pass.verifiedAt && (
        <p className="mb-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          This pass was used at the gate on {formatDateTime(pass.verifiedAt)}. A reprint can&apos;t release the vehicle again.
        </p>
      )}
      <div tabIndex={0} role="region" aria-label={`Gate pass ${pass.number}, scrollable`} className="relative overflow-x-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <article id="gate-pass" data-print-document aria-label={`Gate pass ${pass.number}`} className="flex shrink-0 flex-col rounded-xl border border-border p-[0.25in]">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {lh.issuer.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded garage icon from storage
                <img src={lh.issuer.logoUrl} alt={lh.issuer.name} className="w-24 object-contain" style={{ maxHeight: 48 }} />
              ) : (
                <Logo className="w-24" />
              )}
              <p className="mt-1.5 text-[12px] font-semibold">{lh.issuer.name}</p>
              {lh.branchName && <p className="muted">{lh.branchName}</p>}
              {address && <p className="muted">{address}</p>}
              {phone && <p className="muted">Phone {formatMobile(phone)}</p>}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[20px] leading-none font-bold">GATE PASS</p>
              <span aria-hidden className="mt-1 ml-auto block h-[3px] w-10 rounded-[6px]" style={{ background: "#FE1423" }} />
              <p className="mt-1 font-mono text-[12px] font-semibold">{pass.number}</p>
              <p className="muted mt-0.5">
                Job ID <span className="font-mono">{job.jobNumber}</span>
              </p>
            </div>
          </header>

          <section className="card mt-3">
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
