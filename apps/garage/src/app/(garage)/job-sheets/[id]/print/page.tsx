import { customerRows, vehicleRows } from "@/components/documents/party-rows";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocumentHeader, DocumentNotes, DocumentParties, DocumentSheet, DocumentSignatures, DocumentStyles, DocumentTotals } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";

import { workOrderStatus } from "@/config/status";
import { getJobSheetForPrint } from "@/features/job-sheets/queries";
import { branchIssuer } from "@/server/documents/letterhead";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { documentTotals } from "@/lib/money";
import { formatQty, toMilli } from "@/lib/quantity";

import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Job Card" };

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
      <PageHeader back={`/job-sheets/${wo.id}`}
        title={`Print ${wo.number}`}
        description="A4 job card for the workshop: tasks to tick, parts and labour, signatures."
        actions={
          <>
            <PrintButton label="Print Job Card" />
          </>
        }
      />
      <DocumentSheet label={`Job card ${wo.number}`}>
        <DocumentHeader
          issuer={branchIssuer(lh)}
          title="Job Card"
          flag={wo.status === "rwr" || wo.status === "cancelled" ? workOrderStatus[wo.status].label : wo.reopenCount > 0 ? `Reopened ${wo.reopenCount}×` : null}
        />

        <DocumentParties
          details={{ title: "Service Details", numberLabel: "Job Card No.", number: wo.number, meta: [
            { label: "Checked In", value: formatDateTime(job.checkedInAt) },
            ...(wo.expectedDeliveryAt ? [{ label: "Expected", value: formatDateTime(wo.expectedDeliveryAt) }] : []),
            { label: "Engineer", value: data.engineer ?? <span className="blank" /> },
            { label: "Bay", value: data.bayName ?? <span className="blank" /> },
            { label: "Advisor", value: job.advisor?.name ?? <span className="blank" /> },
          ] }}
          left={{ label: "Customer Details", rows: customerRows(job.customer) }}
          right={{
            label: "Vehicle Details",
            rows: vehicleRows({ ...job.vehicle, fuel: job.vehicle.fuelType, title: [job.vehicle.make, job.vehicle.model, job.vehicle.variant].filter(Boolean).join(" "), odometerKm: job.odometerIn }),
          }}
        />

        <section>
          <p className="label" style={{ marginBottom: 4 }}>Tasks</p>
          <table>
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

        <section>
          <p className="label" style={{ marginBottom: 4 }}>Parts, Services and Labour</p>
          <table>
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
        <DocumentTotals totals={{ subtotal: totals.subtotal, discount: totals.discount, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, roundOff: totals.roundOff, total: totals.total }} interState={false}
          totalLabel="Estimated Total"
          notes={
            <>
              <DocumentNotes title="Complaint">{job.complaint ?? "—"}</DocumentNotes>
              {wo.instructions && <DocumentNotes title="Instructions">{wo.instructions}</DocumentNotes>}
            </>
          }
        />

        <DocumentSignatures
          issuerName={issuerName}
          signers={[
            { label: "Technician Signature", name: data.engineer },
            { label: "Customer Signature", name: job.customer.name },
          ]}
        />
        <p className="muted text-[10px]">
          Job card last updated {formatDate(wo.updatedAt)}. Amounts are estimates; {issuerName} issues the tax invoice at delivery.
        </p>
      </DocumentSheet>
    </>
  );
}
