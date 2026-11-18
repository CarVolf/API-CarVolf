import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailList } from "@/components/layout/detail-list";
import { FUEL_LEVELS, JOB_SOURCES, RWR_REASONS } from "@/config/checklists";
import { inspectionStatus, jobStage } from "@/config/status";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { formatAgo, formatDateTime, formatKm } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { DecisionActions } from "./decision-actions";
import type { getCheckInPanel } from "./queries";

type PanelData = NonNullable<Awaited<ReturnType<typeof getCheckInPanel>>>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 hairline-t border-ui-border-base pt-4">
      <h3 className="txt-compact-small-plus text-ui-fg-subtle">{title}</h3>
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
          <h2 className="h3-core font-mono text-ui-fg-base">{job.jobNumber}</h2>
          <Badge color={tag.color}>{tag.label}</Badge>
        </div>
        <p className="txt-compact-small text-ui-fg-subtle">
          {job.vehicle.make} {job.vehicle.model} · <span className="font-mono">{job.vehicle.registrationNo}</span>
        </p>
        <p className="txt-compact-small text-ui-fg-subtle">
          {job.customer.name} · <span className="txt-numeric">{formatMobile(job.customer.phone)}</span>
        </p>
      </header>

      {reopenedFrom && (
        <p className="flex items-start gap-2 rounded-inner hairline border-ui-tag-blue-border bg-ui-tag-blue-bg px-3 py-2 txt-compact-small text-ui-tag-blue-text">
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
            <p className="txt-compact-small text-ui-fg-muted">Waiting for the service advisor to choose inspection, estimate or return.</p>
          )
        ) : job.stage === "inspection" && inspection ? (
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 txt-compact-small">
              Inspection <span className="font-mono">{inspection.number}</span>
              <Badge color={inspectionStatus[inspection.status].color}>{inspectionStatus[inspection.status].label}</Badge>
            </p>
            {can.viewInspections && (
              <Button variant="secondary" nativeButton={false} render={<Link href={`/inspections/${inspection.id}`} />}>
                Open Inspection
                <ArrowRight />
              </Button>
            )}
          </div>
        ) : job.stage === "estimate" ? (
          <div className="flex flex-col gap-2">
            <p className="txt-compact-small text-ui-fg-subtle">Waiting on the estimate and the customer&apos;s approval.</p>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/estimates/new?job=${job.id}`} />}>
              Open Estimate
              <ArrowRight />
            </Button>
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
          <p className="txt-compact-small text-ui-fg-subtle">This job has moved on from check-in ({tag.label.toLowerCase()}).</p>
        )}
      </Section>

      <Section title="Visit">
        <DetailList
          columns={2}
          items={[
            ["Checked In", <time key="t" dateTime={job.checkedInAt.toISOString()} title={formatDateTime(job.checkedInAt)}>{formatAgo(job.checkedInAt, now)}</time>],
            ["Source", JOB_SOURCES[job.source]],
            ["Odometer", job.odometerIn != null ? <span key="o" className="txt-numeric">{formatKm(job.odometerIn)}</span> : null],
            ["Fuel", job.fuelIn ? FUEL_LEVELS[job.fuelIn] : null],
            ["Service Advisor", job.advisor?.name ?? null],
          ]}
        />
      </Section>

      <Section title="Complaint">
        <p className="txt-small whitespace-pre-line text-ui-fg-base">{job.complaint ?? "—"}</p>
      </Section>

      <Section title="Timeline">
        <JobTimeline events={timeline} />
      </Section>
    </div>
  );
}
