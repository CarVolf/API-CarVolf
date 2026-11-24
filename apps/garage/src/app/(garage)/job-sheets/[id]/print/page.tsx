import { customerRows, vehicleRows } from "@/components/documents/party-rows";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  DocumentHeader,
  DocumentNotes,
  DocumentParties,
  DocumentSectionTitle,
  DocumentSheet,
  DocumentSignatures,
  DocumentStyles,
  DocumentTotals,
} from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";

import { inspectionResult, workOrderStatus } from "@/config/status";
import { getJobSheetForPrint } from "@/features/job-sheets/queries";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { formatDateTime, formatINR } from "@/lib/format";
import { documentTotals } from "@/lib/money";
import { formatQty, toMilli } from "@/lib/quantity";

import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Job Card" };

export default async function PrintJobSheetPage({
  params,
}: PageProps<"/job-sheets/[id]/print">) {
  await requireModule("job_sheets");
  const { id } = await params;
  const data = await getJobSheetForPrint(id);
  if (!data) notFound();
  const { wo, job, letterhead: lh } = data;
  const priced = data.lines;
  const totals = documentTotals(
    priced.map((l) => ({
      quantity: toMilli(l.quantity) / 1000,
      unitPrice: l.unitPrice,
      discount: l.discount,
      taxRate: l.taxRate,
    })),
  );
  const issuerName = lh.issuer.legalName ?? lh.issuer.name;

  return (
    <>
      <DocumentStyles />
      <PageHeader
        back={`/job-sheets/${wo.id}`}
        title={`Print ${wo.number}`}
        description="A4 job card for the workshop."
        actions={
          <>
            <PrintButton label="Print Job Card" />
          </>
        }
      />
      <DocumentSheet
        label={`Job card ${wo.number}`}
        signatures={<DocumentSignatures issuerName={issuerName} />}
      >
        <DocumentHeader
          issuer={lh.issuer}
          title="Job Card"
          flag={
            wo.status === "rwr" || wo.status === "cancelled"
              ? workOrderStatus[wo.status].label
              : wo.reopenCount > 0
                ? `Reopened ${wo.reopenCount}×`
                : null
          }
        />

        <DocumentParties
          details={{
            title: "Service Details",
            numberLabel: "Job Card No.",
            number: wo.number,
            meta: [
              {
                label: "Advisor",
                value: job.advisor?.name ?? <span className="blank" />,
              },
              {
                label: "Engineer",
                value: data.engineer ?? <span className="blank" />,
              },
              { label: "Date & Time", value: formatDateTime(wo.createdAt) },
            ],
          }}
          left={{ label: "Customer Details", rows: customerRows(job.customer) }}
          right={{
            label: "Vehicle Details",
            rows: vehicleRows({
              ...job.vehicle,
              fuel: job.vehicle.fuelType,
              title: [job.vehicle.make, job.vehicle.model, job.vehicle.variant]
                .filter(Boolean)
                .join(" "),
              odometerKm: job.odometerIn,
            }),
          }}
        />

        {/* Services, then parts, then labour and other charges. The service request sits beside the summary. */}
        <div className="flex flex-col" style={{ gap: 16 }}>
          <LineSection
            title="Services"
            lines={priced.filter((l) => l.kind === "service")}
            columns={["Service", "SAC"]}
            empty="No services."
          />
          <LineSection
            title="Parts"
            lines={priced.filter((l) => l.kind === "part")}
            columns={["Part", "HSN"]}
            empty="No parts."
            qty
          />
          {priced.some((l) => l.kind === "labour" || l.kind === "other") && (
            <LineSection
              title="Labour and Other Charges"
              lines={priced.filter((l) => l.kind === "labour" || l.kind === "other")}
              columns={["Charge", "SAC"]}
              empty="No labour or other charges."
            />
          )}
          {data.inspectionPoints.length > 0 && (
            <section>
              <DocumentSectionTitle>Inspection</DocumentSectionTitle>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 28 }}>#</th>
                    <th>Part or Area</th>
                    <th>Condition</th>
                    <th>Note</th>
                    <th style={{ width: 72 }}>Photo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inspectionPoints.map((p, i) => (
                    <tr key={p.id}>
                      <td>{i + 1}</td>
                      <td>{p.title}</td>
                      <td>{inspectionResult[p.result].label}</td>
                      <td>{p.note ?? "—"}</td>
                      <td>
                        {p.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- stored photo, printed as is
                          <img src={p.photoUrl} alt={`Photo of ${p.title}`} style={{ width: 64, height: 48, objectFit: "cover", borderRadius: 4 }} />
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>

        <DocumentTotals
          totals={{
            subtotal: totals.subtotal,
            discount: totals.discount,
            cgst: totals.cgst,
            sgst: totals.sgst,
            igst: totals.igst,
            roundOff: totals.roundOff,
            total: totals.total,
          }}
          interState={false}
          totalLabel="Estimated Total"
          words={false}
          notes={
            <DocumentNotes title="Service Request">
              <span style={{ whiteSpace: "pre-line" }}>{job.complaint?.trim() || "—"}</span>
            </DocumentNotes>
          }
        />
      </DocumentSheet>
    </>
  );
}

type PrintLine =
  Awaited<ReturnType<typeof getJobSheetForPrint>> extends infer D
    ? D extends { lines: (infer L)[] }
      ? L
      : never
    : never;

/** One priced table on the job card: #, item, code, (qty), rate, GST, amount, with its subtotal. */
function LineSection({
  title,
  lines,
  columns,
  empty,
  qty = false,
}: {
  title: string;
  lines: PrintLine[];
  columns: [string, string | null];
  empty: string;
  qty?: boolean;
}) {
  const subtotal = lines.reduce((sum, l) => sum + l.taxableAmount, 0);
  if (lines.length === 0) {
    return (
      <section
        className="flex items-baseline justify-between"
        style={{ fontSize: 11 }}
      >
        <span style={{ fontSize: 13, fontWeight: 600 }}>{title}</span>
        <span className="muted">{empty}</span>
      </section>
    );
  }
  return (
    <section>
      <DocumentSectionTitle total={formatINR(subtotal / 100)}>
        {title}
      </DocumentSectionTitle>
      <table>
        <thead>
          <tr>
            <th style={{ width: 28 }}>#</th>
            <th>{columns[0]}</th>
            {columns[1] && <th>{columns[1]}</th>}
            {qty && <th className="num">Qty</th>}
            <th className="num">Rate</th>
            <th className="num">GST</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.id}>
              <td>{i + 1}</td>
              <td>
                <div>{l.description}</div>
                {l.partNumber && (
                  <div className="muted font-mono text-[11px]">
                    {l.partNumber}
                  </div>
                )}
              </td>
              {columns[1] && <td className="font-mono">{l.hsnSac ?? ""}</td>}
              {qty && <td className="num">{formatQty(l.quantity, l.unit)}</td>}
              <td className="num">{formatINR(l.unitPrice / 100)}</td>
              <td className="num">{formatRateBp(l.taxRate)}</td>
              <td className="num amount">{formatINR(l.taxableAmount / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
