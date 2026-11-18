import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DocumentHeader, DocumentParties, DocumentSheet, DocumentStyles, DocumentTotals } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import { FUEL_LEVELS } from "@/config/checklists";
import { workOrderStatus } from "@/config/status";
import { getJobSheetForPrint } from "@/features/job-sheets/queries";
import { branchIssuer } from "@/server/documents/letterhead";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { formatDate, formatDateTime, formatINR, formatKm } from "@/lib/format";
import { documentTotals } from "@/lib/money";
import { formatQty, toMilli } from "@/lib/quantity";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Job Sheet" };

export default async function PrintJobSheetPage({ params }: PageProps<"/job-sheets/[id]/print">) {
  await requireModule("job_sheets");
  const { id } = await params;
  const data = await getJobSheetForPrint(id);
  if (!data) notFound();
  const { wo, job, letterhead: lh } = data;
  const priced = data.lines;
  const totals = documentTotals(priced.map((l) => ({ quantity: toMilli(l.quantity) / 1000, unitPrice: l.unitPrice, discount: l.discount, taxRate: l.taxRate })));
  const issuerName = lh.issuer.legalName ?? lh.issuer.name;

  return (
    <>
      <DocumentStyles />
      <PageHeader
        title={`Print ${wo.number}`}
        description="A4 job sheet for the workshop: tasks to tick, parts and labour, signatures."
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/job-sheets/${wo.id}`} />}>
              <ArrowLeft />
              Back to Job Sheet
            </Button>
            <PrintButton label="Print Job Sheet" />
          </>
        }
      />
      <DocumentSheet label={`Job sheet ${wo.number}`}>
        <DocumentHeader
          issuer={branchIssuer(lh)}
          title="Job Sheet"
          number={wo.number}
          flag={wo.status === "rwr" || wo.status === "cancelled" ? workOrderStatus[wo.status].label : wo.reopenCount > 0 ? `Reopened ${wo.reopenCount}×` : null}
          meta={[
            { label: "Job ID", value: <span className="font-mono">{job.jobNumber}</span> },
            { label: "Checked In", value: formatDateTime(job.checkedInAt) },
            ...(wo.expectedDeliveryAt ? [{ label: "Expected", value: formatDateTime(wo.expectedDeliveryAt) }] : []),
          ]}
        />

        <DocumentParties
          left={{
            label: "Customer",
            lines: [job.customer.name, job.customer.phone ? `Phone ${formatMobile(job.customer.phone)}` : null, job.customer.gstin ? <>GSTIN <span className="font-mono">{job.customer.gstin}</span></> : null],
          }}
          right={{
            label: "Vehicle",
            lines: [
              <span key="r" className="font-mono">{job.vehicle.registrationNo}</span>,
              [job.vehicle.make, job.vehicle.model, job.vehicle.variant].filter(Boolean).join(" "),
              [job.odometerIn != null ? `Odometer ${formatKm(job.odometerIn)}` : null, job.fuelIn ? `Fuel ${FUEL_LEVELS[job.fuelIn]}` : null].filter(Boolean).join(" · ") || null,
            ],
          }}
        />

        <section className="rule mt-4 grid grid-cols-3 gap-6 border-t pt-4">
          <div>
            <p className="label">Engineer</p>
            <p className="mt-1">{data.engineer ?? <span className="blank" />}</p>
          </div>
          <div>
            <p className="label">Bay</p>
            <p className="mt-1">{data.bayName ?? <span className="blank" />}</p>
          </div>
          <div>
            <p className="label">Advisor</p>
            <p className="mt-1">{job.advisor?.name ?? <span className="blank" />}</p>
          </div>
        </section>

        <section className="avoid-break rule mt-4 border-t pt-4">
          <p className="label">Complaint</p>
          <p className="mt-1 whitespace-pre-line">{job.complaint ?? "—"}</p>
        </section>

        <section className="mt-6">
          <p className="label">Tasks</p>
          <table className="mt-1">
            <thead>
              <tr>
                <th style={{ width: 32 }}>Done</th>
                <th>Task</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {data.tasks.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">
                    No tasks.
                  </td>
                </tr>
              ) : (
                data.tasks.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <span
                        aria-label={t.status === "done" ? "Done" : t.status === "skipped" ? "Skipped" : "Not done"}
                        style={{ display: "inline-block", width: 14, height: 14, border: "1px solid #111", textAlign: "center", lineHeight: "12px", fontSize: 11 }}
                      >
                        {t.status === "done" ? "✓" : t.status === "skipped" ? "–" : ""}
                      </span>
                    </td>
                    <td>{t.title}</td>
                    <td className="muted">{t.action ?? ""}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        <section className="mt-6">
          <p className="label">Parts, Services and Labour</p>
          <table className="mt-1">
            <thead>
              <tr>
                <th style={{ width: 28 }}>#</th>
                <th>Item</th>
                <th>HSN/SAC</th>
                <th className="num">Qty</th>
                <th className="num">Rate</th>
                <th className="num">GST</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {priced.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    No lines yet.
                  </td>
                </tr>
              ) : (
                priced.map((l, i) => (
                  <tr key={l.id}>
                    <td>{i + 1}</td>
                    <td>
                      <div>{l.description}</div>
                      {l.partNumber && <div className="muted font-mono text-[11px]">{l.partNumber}</div>}
                    </td>
                    <td className="font-mono">{l.hsnSac ?? ""}</td>
                    <td className="num">{formatQty(l.quantity, l.unit)}</td>
                    <td className="num">{formatINR(l.unitPrice / 100)}</td>
                    <td className="num">{formatRateBp(l.taxRate)}</td>
                    <td className="num">{formatINR(l.taxableAmount / 100)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
        <DocumentTotals totals={{ subtotal: totals.subtotal, discount: totals.discount, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, roundOff: totals.roundOff, total: totals.total }} interState={false} totalLabel="Estimated Total" />

        {wo.instructions && (
          <section className="avoid-break rule mt-6 border-t pt-4">
            <p className="label">Instructions</p>
            <p className="mt-1 whitespace-pre-line">{wo.instructions}</p>
          </section>
        )}

        <footer className="avoid-break mt-16 flex justify-between gap-8">
          <div className="w-56 text-center">
            <p className="muted">{data.engineer ?? " "}</p>
            <div className="rule mt-12 border-t pt-1">Technician Signature</div>
          </div>
          <div className="w-56 text-center">
            <p className="muted">{job.customer.name}</p>
            <div className="rule mt-12 border-t pt-1">Customer Signature</div>
          </div>
        </footer>
        <p className="mt-6 muted text-[11px]">
          Job sheet last updated {formatDate(wo.updatedAt)}. Amounts are estimates; {issuerName} issues the tax invoice at delivery.
        </p>
      </DocumentSheet>
    </>
  );
}
