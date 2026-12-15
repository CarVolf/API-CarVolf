import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { DetailList } from "@/components/layout/detail-list";
import { FUEL_LEVELS, JOB_SOURCES, RWR_REASONS } from "@bms-carvolf/core/config/checklists";
import { inspectionStatus, jobStage } from "@bms-carvolf/core/config/status";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { formatAgo, formatDateTime, formatKm } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { DecisionActions } from "./decision-actions";
import type { getCheckInPanel } from "@bms-carvolf/core/features/check-in/queries";

type PanelData = NonNullable<Awaited<ReturnType<typeof getCheckInPanel>>>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** The selected job: what happens next, the visit, the complaint and the timeline. */
export function CheckInPanel({
  data,
  now,
  staff,
  can,
}: {
  data: PanelData;
  now: Date;
  staff: { id: string; name: string }[];
  can: { decide: boolean; viewInspections: boolean };
}) {
  const { job, timeline, inspection, rwr, reopenedFrom } = data;
  const tag = jobStage[job.stage];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1 pr-10">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold font-mono text-foreground">{job.jobNumber}</h2>
          <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>
        </div>
        <p className="text-sm text-muted-foreground">
          {job.vehicle.make} {job.vehicle.model} · <span className="font-mono">{job.vehicle.registrationNo}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {job.customer.name} · <span className="tabular-nums">{formatMobile(job.customer.phone)}</span>
        </p>
      </header>

      {reopenedFrom && (
        <p className="flex items-start gap-2 rounded-md border border-info/30 bg-info-subtle px-3 py-2 text-sm text-info-text">
          <History className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Returning after RWR on <span className="font-mono">{reopenedFrom.jobNumber}</span>. The earlier visit stays on the vehicle&apos;s history.
          </span>
        </p>
      )}

      <Section title="Next Step">
        {job.stage === "checked_in" ? (
          can.decide ? (
            <DecisionActions jobId={job.id} jobNumber={job.jobNumber} staff={staff} />
          ) : (
            <p className="text-sm text-muted-foreground">Waiting for the service advisor to choose inspection, estimate or return.</p>
          )
        ) : job.stage === "inspection" && inspection ? (
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-sm">
              Inspection <span className="font-mono">{inspection.number}</span>
              <StatusBadge tone={inspectionStatus[inspection.status].color}>{inspectionStatus[inspection.status].label}</StatusBadge>
            </p>
            {can.viewInspections && (
              <Button variant="outline" asChild><Link href={`/inspections/${inspection.id}`}>Open Inspection
                <ArrowRight /></Link></Button>
            )}
          </div>
        ) : job.stage === "estimate" ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Waiting on the estimate and the customer&apos;s approval.</p>
            <Button variant="outline" asChild><Link href={`/estimates/new?job=${job.id}`}>Open Estimate
              <ArrowRight /></Link></Button>
          </div>
        ) : job.stage === "rwr" && rwr ? (
          <DetailList
            columns={1}
            items={[
              ["Returned Without Repair", formatDateTime(rwr.at)],
              ["Reason", RWR_REASONS[rwr.reason]],
              ["Note", rwr.note],
            ]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">This job has moved on from check-in ({tag.label.toLowerCase()}).</p>
        )}
      </Section>

      <Section title="Visit">
        <DetailList
          columns={2}
          items={[
            ["Checked In", <time key="t" dateTime={job.checkedInAt.toISOString()} title={formatDateTime(job.checkedInAt)}>{formatAgo(job.checkedInAt, now)}</time>],
            ["Source", JOB_SOURCES[job.source]],
            ["Odometer", job.odometerIn != null ? <span key="o" className="tabular-nums">{formatKm(job.odometerIn)}</span> : null],
            ["Fuel", job.fuelIn ? FUEL_LEVELS[job.fuelIn] : null],
            ["Service Advisor", job.advisor?.name ?? null],
          ]}
        />
      </Section>

      <Section title="Complaint">
        <p className="text-sm whitespace-pre-line text-foreground">{job.complaint ?? "—"}</p>
      </Section>

      <Section title="Timeline">
        <JobTimeline events={timeline} />
      </Section>
    </div>
  );
}
