import Link from "next/link";
import { CarFront } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { jobStage } from "@/config/status";
import { formatDateTime } from "@/lib/format";
import { estimateLabel } from "./schemas";
import type { PickerJob } from "./queries";

/** Open visits at the active branch. Each estimate belongs to one visit. */
export function JobPicker({ jobs, branchName, canCheckIn }: { jobs: PickerJob[]; branchName: string; canCheckIn: boolean }) {
  if (jobs.length === 0) {
    return (
      <Card className="py-0">
        <EmptyState
          icon={CarFront}
          title={`No open jobs at ${branchName}`}
          description="An estimate is raised for a checked-in vehicle. Check the vehicle in first."
          action={
            canCheckIn ? (
              <Button nativeButton={false} render={<Link href="/check-in" />}>
                Go to Check-In
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }
  return (
    <Card className="gap-0 py-0">
      <ul className="flex flex-col">
        {jobs.map((j, i) => {
          const tag = jobStage[j.stage];
          return (
            <li key={j.id} className={`flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 ${i > 0 ? "hairline-t border-ui-border-base" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="txt-compact-medium">
                  <span className="font-mono">{j.jobNumber}</span> · {j.customerName}
                </p>
                <p className="txt-compact-xsmall text-ui-fg-muted">
                  {j.vehicle} · <span className="font-mono">{j.registrationNo}</span> · checked in {formatDateTime(j.checkedInAt)}
                  {j.complaint ? ` · ${j.complaint}` : ""}
                </p>
              </div>
              <Badge color={tag.color}>{tag.label}</Badge>
              {j.estimateId ? (
                <Button variant="transparent" size="small" nativeButton={false} render={<Link href={`/estimates/${j.estimateId}`} />}>
                  Open {estimateLabel(j.estimateNumber!, j.estimateVersion!)}
                </Button>
              ) : (
                <Button variant="secondary" size="small" nativeButton={false} render={<Link href={`/estimates/new?job=${j.id}`} />}>
                  Create Estimate
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
