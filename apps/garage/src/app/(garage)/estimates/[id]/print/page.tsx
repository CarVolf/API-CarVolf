import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { DocumentHeader, DocumentParties, DocumentSheet, DocumentSignatures, DocumentStyles, DocumentTotals } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import { FUEL_LEVELS } from "@/config/checklists";
import { estimatePrintContext, getEstimate, type EstimateLineRow } from "@/features/estimates/queries";
import { CHARGE_KIND_LABELS, displayStatus, estimateLabel, isInterState, lineGross, savedTotals } from "@/features/estimates/schemas";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { formatDate, formatDuration, formatINR, formatKm } from "@/lib/format";
import { formatQty } from "@/lib/quantity";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Estimate" };

type Props = { params: Promise<{ id: string }> };

function Section({ title, lines, withGst, detail }: { title: string; lines: EstimateLineRow[]; withGst: boolean; detail: "qty" | "time" | "type" }) {
  if (lines.length === 0) return null;
  return (
    <section className="avoid-break mt-6">
      <p className="label">{title}</p>
      <table className="mt-1">
        <thead>
          <tr>
            <th style={{ width: 28 }}>#</th>
            <th>Description</th>
            <th>{detail === "qty" ? "HSN" : "SAC"}</th>
            <th className="num">{detail === "qty" ? "Qty" : detail === "time" ? "Time" : "Type"}</th>
            <th className="num">Price</th>
            {withGst && <th className="num">GST</th>}
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.id}>
              <td>{i + 1}</td>
              <td>
                <div>{l.description}</div>
                {l.partNumber && <div className="muted font-mono text-[11px]">{l.partNumber}</div>}
              </td>
              <td className="font-mono">{l.hsnSac ?? ""}</td>
              <td className="num">
                {detail === "qty" ? formatQty(l.quantity, l.unit) : detail === "time" ? (l.minutes ? formatDuration(l.minutes) : "") : CHARGE_KIND_LABELS[l.kind as "labour" | "other"]}
              </td>
              <td className="num">{formatINR(l.unitPrice / 100)}</td>
              {withGst && <td className="num">{formatRateBp(l.taxRate)}</td>}
              <td className="num">{formatINR(lineGross(l) / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function PrintEstimatePage({ params }: Props) {
  await requireModule("estimates");
  const { id } = await params;
  await connection(); // the "Expired" flag depends on today
  const data = await getEstimate(id);
  if (!data) notFound();
  const { estimate: e, job, lines } = data;
  const { issuer, settings } = await estimatePrintContext(job.branchId);
  const terms = settings.estimateTerms;
  const issuerGstin = issuer.gstin;
  const interState = isInterState(job.customer.gstin, issuerGstin);
  const totals = savedTotals(lines, interState);
  const status = displayStatus(e, new Date());
  const label = estimateLabel(e.number, e.version);
  const flag = !e.isCurrent ? `Superseded (version ${e.version})` : status === "draft" ? "Draft" : status === "expired" ? "Expired" : status === "rejected" ? "Rejected" : e.version > 1 ? `Version ${e.version}` : null;
  const services = lines.filter((l) => l.kind === "service");
  const parts = lines.filter((l) => l.kind === "part");
  const charges = lines.filter((l) => l.kind === "labour" || l.kind === "other");

  return (
    <>
      <DocumentStyles />
      <PageHeader
        title={`Print ${label}`}
        description="A4. Use your browser's print dialog to print or save as PDF for the customer."
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/estimates/${e.id}`} />}>
              <ArrowLeft />
              Back to Estimate
            </Button>
            <PrintButton label="Print Estimate" />
          </>
        }
      />
      <DocumentSheet label={`Estimate ${label}`}>
        <DocumentHeader
          issuer={issuer}
          title="Estimate"
          number={label}
          flag={flag}
          meta={[
            { label: "Date", value: formatDate(e.sentAt ?? e.createdAt) },
            ...(e.validUntil ? [{ label: "Valid Until", value: formatDate(e.validUntil) }] : []),
            { label: "Job ID", value: <span className="font-mono">{job.jobNumber}</span> },
          ]}
        />
        <DocumentParties
          left={{
            label: "Customer",
            lines: [
              job.customer.name,
              `Mobile ${formatMobile(job.customer.phone)}`,
              job.customer.gstin ? (
                <>
                  GSTIN <span className="font-mono">{job.customer.gstin}</span>
                </>
              ) : null,
            ],
          }}
          right={{
            label: "Vehicle",
            lines: [
              `${job.vehicle.make} ${job.vehicle.model}${job.vehicle.variant ? ` ${job.vehicle.variant}` : ""}`,
              <span key="r" className="font-mono">
                {job.vehicle.registrationNo}
              </span>,
              [job.odometerIn != null ? `Odometer ${formatKm(job.odometerIn)}` : null, job.fuelIn ? `Fuel ${FUEL_LEVELS[job.fuelIn]}` : null].filter(Boolean).join(" · ") || null,
            ],
          }}
        />
        {job.complaint && (
          <p className="mt-4">
            <span className="muted">Complaint: </span>
            {job.complaint}
          </p>
        )}

        <Section title="Services" lines={services} withGst={e.withGst} detail="time" />
        <Section title="Parts" lines={parts} withGst={e.withGst} detail="qty" />
        <Section title="Labour and Other Charges" lines={charges} withGst={e.withGst} detail="type" />

        <DocumentTotals totals={totals} interState={interState} withGst={e.withGst} totalLabel="Grand Total" />

        <section className="avoid-break rule mt-6 border-t pt-4">
          <p className="font-semibold">Terms</p>
          <ol className="mt-1 list-decimal pl-5">
            {e.validUntil ? <li>This estimate is valid until {formatDate(e.validUntil)}.</li> : <li>Validity starts when the estimate is sent.</li>}
            <li>Prices are estimates; additional work found during the repair is quoted separately before it is done.</li>
            {!e.withGst && <li>Prices are shown without GST.</li>}
          </ol>
          {terms && <p className="mt-2 whitespace-pre-line">{terms}</p>}
          {e.notes && (
            <>
              <p className="mt-3 font-semibold">Notes</p>
              <p className="whitespace-pre-line">{e.notes}</p>
            </>
          )}
        </section>

        <DocumentSignatures issuerName={issuer.legalName ?? issuer.name} customer />
      </DocumentSheet>
    </>
  );
}
