import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { DocumentHeader, DocumentSheet, DocumentStyles } from "@/components/documents/document";
import { PageHeader } from "@/components/layout/page-header";
import { PrintButton } from "@/components/layout/print-button";
import { Button } from "@/components/ui/button";
import { RWR_REASONS } from "@/config/checklists";
import { RWR_EXPORT_LIMIT, rwrCasesForExport, rwrStats } from "@/features/rwr/queries";
import { branchIssuer, letterhead } from "@/server/documents/letterhead";
import { rwrHref } from "@/features/rwr/rwr-nav";
import { FOLLOW_UP_LABELS, parseRwrFilters, periodLabel, RWR_STAGE_LABELS, RWR_TABS } from "@/features/rwr/schemas";
import { formatDate, formatDateTime } from "@/lib/format";
import { requireModule } from "@/server/auth/session";
import { rwrCaseStatus } from "@/config/status";

export const metadata: Metadata = { title: "RWR Report" };

const pct = (n: number, total: number) => (total ? `${Math.round((n * 100) / total)}%` : "0%");

export default async function RwrReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireModule("rwr", "export");
  await connection(); // the period is relative to today
  const filters = parseRwrFilters(await searchParams);
  const g = ctx.garage.id;
  const [stats, rows, lh] = await Promise.all([rwrStats(g, ctx.branch.id, filters.period), rwrCasesForExport(g, ctx.branch.id, filters), letterhead(g, ctx.branch.id)]);
  const now = new Date();
  const tabLabel = RWR_TABS.find((t) => t.key === filters.tab)!.label;
  const scope = [tabLabel, filters.reason ? RWR_REASONS[filters.reason] : null, filters.q ? `Search "${filters.q}"` : null].filter(Boolean).join(" · ");

  const breakdown = (title: string, items: { label: string; count: number }[]) => (
    <div className="avoid-break">
      <p className="label">{title}</p>
      <table className="mt-1">
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td className="muted">None</td>
            </tr>
          ) : (
            items.map((i) => (
              <tr key={i.label}>
                <td>{i.label}</td>
                <td className="num">{i.count}</td>
                <td className="num muted">{pct(i.count, stats.total)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <DocumentStyles />
      <PageHeader
        title="RWR Report"
        description={`${periodLabel(filters.period)} at ${ctx.branch.name}. Print or save as PDF from the print dialog.`}
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href={rwrHref(filters)} />}>
              <ArrowLeft />
              Back to RWR
            </Button>
            <PrintButton label="Print Report" />
          </>
        }
      />
      <DocumentSheet label="Return without repair report">
        <DocumentHeader
          issuer={branchIssuer(lh)}
          title="Return Without Repair"
          number={periodLabel(filters.period)}
          meta={[
            { label: "Branch", value: ctx.branch.name },
            { label: "Showing", value: scope },
            { label: "Generated", value: formatDateTime(now) },
          ]}
        />

        <section className="rule mt-6 grid grid-cols-4 gap-6 border-t pt-4">
          {[
            ["Total RWR", String(stats.total)],
            ["Awaiting Handover", String(stats.awaiting)],
            ["Rejected Estimates", String(stats.rejectedEstimates)],
            ["Top Reason", stats.topReason ? RWR_REASONS[stats.topReason.reason] : "—"],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="label">{label}</p>
              <p className="mt-1 text-[15px] font-semibold">{value}</p>
            </div>
          ))}
        </section>

        <section className="mt-6 grid grid-cols-3 gap-6">
          {breakdown("Reasons", stats.byReason.map((r) => ({ label: RWR_REASONS[r.reason], count: r.count })))}
          {breakdown("Where Customers Walk Away", stats.byStage.map((s) => ({ label: RWR_STAGE_LABELS[s.stage], count: s.count })))}
          {breakdown("Follow-up Outcomes", stats.byFollowUp.map((f) => ({ label: FOLLOW_UP_LABELS[f.status], count: f.count })))}
        </section>

        <section className="mt-6">
          <p className="label">Cases ({rows.length})</p>
          <table className="mt-1">
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Customer &amp; Vehicle</th>
                <th>Reason</th>
                <th>Stage</th>
                <th>Raised</th>
                <th>Follow-up</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    No cases for these filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="avoid-break">
                    <td className="font-mono whitespace-nowrap">{r.jobNumber}</td>
                    <td>
                      <div>{r.customer}</div>
                      <div className="muted">
                        {r.vehicle} · <span className="font-mono">{r.registrationNo}</span>
                      </div>
                    </td>
                    <td>
                      <div>{RWR_REASONS[r.reason]}</div>
                      {r.reasonNote && <div className="muted">{r.reasonNote}</div>}
                    </td>
                    <td>{RWR_STAGE_LABELS[r.stage]}</td>
                    <td className="whitespace-nowrap">{formatDate(r.raisedAt)}</td>
                    <td>
                      <div>{FOLLOW_UP_LABELS[r.followUpStatus]}</div>
                      {r.returnedJobNumber ? (
                        <div className="muted font-mono">{r.returnedJobNumber}</div>
                      ) : r.followUpAt ? (
                        <div className="muted">{formatDate(r.followUpAt)}</div>
                      ) : null}
                    </td>
                    <td>{rwrCaseStatus[r.handedBackAt ? "handed_back" : "awaiting"].label}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {rows.length >= RWR_EXPORT_LIMIT && <p className="mt-2 muted">Showing the latest {RWR_EXPORT_LIMIT} cases. Narrow the period for the rest.</p>}
        </section>
      </DocumentSheet>
    </>
  );
}
