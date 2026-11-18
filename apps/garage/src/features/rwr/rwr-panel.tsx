import Link from "next/link";
import { ArrowRight, CheckCircle2, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailList } from "@/components/layout/detail-list";
import { RWR_REASONS } from "@/config/checklists";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { formatDate, formatDateTime, formatKm } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { FollowUpForm, HandOverButton } from "./case-actions";
import type { RwrCaseDetail } from "./queries";
import { FOLLOW_UP_LABELS, RWR_STAGE_LABELS } from "./schemas";
import { rwrCaseStatus } from "@/config/status";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 hairline-t border-ui-border-base pt-4">
      <h3 className="txt-compact-small-plus text-ui-fg-subtle">{title}</h3>
      {children}
    </section>
  );
}

const dateInputIST = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(d));

/** The selected case: handover, follow-up, why the customer left, the visit and its timeline. */
export function RwrPanel({ data, can }: { data: RwrCaseDetail; can: { edit: boolean; checkIn: boolean } }) {
  const { case: c, job, returnedJob, timeline } = data;
  const status = rwrCaseStatus[c.handedBackAt ? "handed_back" : "awaiting"];
  const returned = c.followUpStatus === "returned";

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1 pr-10">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="h3-core font-mono text-ui-fg-base">{job.jobNumber}</h2>
          <Badge color={status.color}>{status.label}</Badge>
        </div>
        <p className="txt-compact-small text-ui-fg-subtle">
          {job.vehicle.make} {job.vehicle.model} · <span className="font-mono">{job.vehicle.registrationNo}</span>
        </p>
        <p className="txt-compact-small text-ui-fg-subtle">
          {job.customer.name} · <span className="txt-numeric">{formatMobile(job.customer.phone)}</span>
        </p>
      </header>

      <Section title="Handover">
        {c.handedBackAt ? (
          <p className="flex items-center gap-2 txt-compact-small text-ui-fg-base">
            <CheckCircle2 className="size-4 text-ui-tag-green-icon" aria-hidden />
            Handed back {formatDateTime(c.handedBackAt)}
          </p>
        ) : can.edit ? (
          <div className="flex flex-col gap-2">
            <p className="txt-compact-small text-ui-fg-subtle">The vehicle is still at the garage. Mark it handed back when the customer takes it.</p>
            <div>
              <HandOverButton caseId={c.id} jobNumber={job.jobNumber} />
            </div>
          </div>
        ) : (
          <p className="txt-compact-small text-ui-fg-muted">The vehicle is still at the garage, waiting for the customer.</p>
        )}
      </Section>

      <Section title="Why the Customer Left">
        <DetailList
          columns={2}
          items={[
            ["Reason", RWR_REASONS[c.reason]],
            ["Stage", RWR_STAGE_LABELS[c.stage]],
            ["Raised", formatDateTime(c.createdAt)],
            ["Raised By", data.raisedBy],
          ]}
        />
        {c.reasonNote && <p className="txt-small whitespace-pre-line text-ui-fg-base">{c.reasonNote}</p>}
      </Section>

      <Section title="Follow-up">
        {returned ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-start gap-2 rounded-inner hairline border-ui-tag-blue-border bg-ui-tag-blue-bg px-3 py-2 txt-compact-small text-ui-tag-blue-text">
              <History className="mt-0.5 size-4 shrink-0" aria-hidden />
              {returnedJob ? (
                <span>
                  The customer came back. New visit{" "}
                  {can.checkIn ? (
                    <Link href={`/check-in?job=${returnedJob.id}`} className="font-mono underline">
                      {returnedJob.jobNumber}
                    </Link>
                  ) : (
                    <span className="font-mono">{returnedJob.jobNumber}</span>
                  )}
                  .
                </span>
              ) : (
                <span>The customer came back.</span>
              )}
            </p>
            {c.followUpNotes && <p className="txt-small whitespace-pre-line text-ui-fg-base">{c.followUpNotes}</p>}
          </div>
        ) : can.edit ? (
          <FollowUpForm
            key={`${c.id}-${new Date(c.updatedAt).getTime()}`}
            caseId={c.id}
            initial={{
              status: c.followUpStatus as "not_contacted" | "will_return" | "not_interested",
              notes: c.followUpNotes ?? "",
              followUpOn: c.followUpAt ? dateInputIST(c.followUpAt) : "",
            }}
          />
        ) : (
          <>
            <DetailList
              columns={2}
              items={[
                ["Outcome", FOLLOW_UP_LABELS[c.followUpStatus]],
                ["Follow-up Date", c.followUpAt ? formatDate(c.followUpAt) : null],
              ]}
            />
            {c.followUpNotes && <p className="txt-small whitespace-pre-line text-ui-fg-base">{c.followUpNotes}</p>}
          </>
        )}
        {!returned && can.checkIn && (
          <div>
            <Button variant="secondary" nativeButton={false} render={<Link href={`/check-in?vehicle=${job.vehicle.id}`} />}>
              Customer Returned · Reopen in Check-In
              <ArrowRight />
            </Button>
          </div>
        )}
      </Section>

      <Section title="Visit">
        <DetailList
          columns={2}
          items={[
            ["Checked In", formatDateTime(job.checkedInAt)],
            ["Odometer", job.odometerIn != null ? <span key="o" className="txt-numeric">{formatKm(job.odometerIn)}</span> : null],
            ["Service Advisor", job.advisor?.name ?? null],
            ["Closed", data.closedAt ? formatDateTime(data.closedAt) : null],
          ]}
        />
        <div>
          <p className="txt-compact-xsmall text-ui-fg-muted">Complaint</p>
          <p className="mt-0.5 txt-small whitespace-pre-line text-ui-fg-base">{job.complaint ?? "—"}</p>
        </div>
      </Section>

      <Section title="Timeline">
        <JobTimeline events={timeline} />
      </Section>
    </div>
  );
}
