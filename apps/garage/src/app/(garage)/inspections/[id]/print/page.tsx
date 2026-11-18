import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { DocumentHeader, DocumentParties, DocumentSheet, DocumentSignatures, DocumentStyles } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import {
  CUSTOM_SECTION,
  FUEL_LEVELS,
  INSPECTION_ACTIONS,
  INSPECTION_CONDITIONS,
  INSPECTION_SECTIONS,
  INSPECTION_TYPES,
  inspectionSectionLabel,
  type InspectionAction,
  type InspectionCondition,
} from "@/config/checklists";
import { inspectionResult, priorityTag } from "@/config/status";
import { getInspection } from "@/features/inspections/queries";
import { letterhead } from "@/server/documents/letterhead";
import { formatDate, formatDateTime, formatKm } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Print Inspection Report" };

const SECTION_ORDER = [...INSPECTION_SECTIONS.map((s) => s.key), CUSTOM_SECTION.key];

export default async function PrintInspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireModule("inspections");
  const { id } = await params;
  const data = await getInspection(ctx.garage.id, id);
  if (!data) notFound();
  const { issuer } = await letterhead(ctx.garage.id, data.job.branchId);
  const { job } = data;

  const counts = { ok: 0, attention: 0, issue: 0, unchecked: 0 };
  for (const i of data.items) counts[i.result ?? "unchecked"]++;
  const sections = [...new Set(data.items.map((i) => i.section))].sort((a, b) => {
    const ia = SECTION_ORDER.indexOf(a);
    const ib = SECTION_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return (
    <>
      <DocumentStyles />
      <PageHeader
        title={`Print ${data.number}`}
        description={data.status === "completed" ? "A4 inspection report for the customer." : "This inspection isn't completed yet; the report is marked Draft."}
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/inspections/${data.id}`} />}>
              <ArrowLeft />
              Back to Inspection
            </Button>
            <PrintButton label="Print Report" />
          </>
        }
      />
      <DocumentSheet label={`Inspection report ${data.number}`}>
        <DocumentHeader
          issuer={issuer}
          title="Inspection Report"
          number={data.number}
          flag={data.status === "completed" ? null : "Draft"}
          meta={[
            { label: "Job ID", value: <span className="font-mono">{job.jobNumber}</span> },
            { label: "Date", value: formatDate(data.completedAt ?? data.createdAt) },
            { label: "Type", value: INSPECTION_TYPES[data.type] },
            { label: "Priority", value: priorityTag[data.priority].label },
            { label: "Inspector", value: data.inspector ?? "—" },
          ]}
        />
        <DocumentParties
          left={{
            label: "Customer",
            lines: [job.customer.name, `Phone ${formatMobile(job.customer.phone)}`, job.customer.gstin ? `GSTIN ${job.customer.gstin}` : null],
          }}
          right={{
            label: "Vehicle",
            lines: [
              [job.vehicle.make, job.vehicle.model, job.vehicle.variant].filter(Boolean).join(" "),
              <span key="r" className="font-mono">
                {job.vehicle.registrationNo}
              </span>,
              [job.odometerIn != null ? `Odometer ${formatKm(job.odometerIn)}` : null, job.fuelIn ? `Fuel ${FUEL_LEVELS[job.fuelIn]}` : null].filter(Boolean).join(" · ") || null,
              `Checked in ${formatDateTime(job.checkedInAt)}`,
            ],
          }}
        />

        {job.complaint && (
          <section className="rule mt-4 border-t pt-3">
            <p className="label">Customer Complaint</p>
            <p className="mt-1 whitespace-pre-line">{job.complaint}</p>
          </section>
        )}

        <section className="avoid-break rule mt-4 border-t pt-3">
          <p className="label">Summary</p>
          <p className="mt-1">
            {data.items.length} items checked: {counts.ok} OK · {counts.attention} need attention · {counts.issue} issues
            {counts.unchecked ? ` · ${counts.unchecked} not checked` : ""}
          </p>
        </section>

        {sections.map((s) => (
          <section key={s} className="mt-5">
            <p className="font-semibold">{inspectionSectionLabel(s)}</p>
            <table className="mt-1">
              <thead>
                <tr>
                  <th style={{ width: "28%" }}>Component</th>
                  <th style={{ width: "12%" }}>Result</th>
                  <th style={{ width: "14%" }}>Condition</th>
                  <th style={{ width: "20%" }}>Action</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {data.items
                  .filter((i) => i.section === s)
                  .map((i) => (
                    <tr key={i.id} className="avoid-break">
                      <td>{i.component}</td>
                      <td style={{ fontWeight: i.result && i.result !== "ok" ? 600 : undefined }}>{i.result ? inspectionResult[i.result].label : "Not checked"}</td>
                      <td>{i.condition ? (INSPECTION_CONDITIONS[i.condition as InspectionCondition]?.label ?? i.condition) : ""}</td>
                      <td>
                        {i.action ? (INSPECTION_ACTIONS[i.action as InspectionAction] ?? i.action) : ""}
                        {i.action === "replace" && i.partName && (
                          <div className="muted text-[11px]">
                            {i.partName} <span className="font-mono">{i.partNumber}</span>
                          </div>
                        )}
                      </td>
                      <td>{i.remarks ?? ""}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        ))}

        <section className="avoid-break rule mt-6 border-t pt-3">
          <p className="muted">
            Items marked Attention or Issue need work. Items with the action Monitor should be checked again at the next service.
          </p>
        </section>

        <DocumentSignatures issuerName={issuer.legalName ?? issuer.name} customer />
      </DocumentSheet>
    </>
  );
}
