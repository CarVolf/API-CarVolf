import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { jobStage } from "@/config/status";
import { FUEL_LEVELS } from "@/config/checklists";
import { formatKm } from "@/lib/format";
import type { JobSummary } from "./queries";

/**
 * One-line visit header shared by inspection, estimate and job sheet pages:
 * Job ID · vehicle · customer · odometer · fuel · stage.
 */
export function JobStrip({ job, showStage = true }: { job: JobSummary; showStage?: boolean }) {
  const tag = jobStage[job.stage];
  const items: [string, React.ReactNode][] = [
    ["Job ID", <span key="j" className="font-mono">{job.jobNumber}</span>],
    [
      "Vehicle",
      <Link key="v" href={`/vehicles/${job.vehicle.id}`} className="hover:underline">
        {job.vehicle.make} {job.vehicle.model} · <span className="font-mono">{job.vehicle.registrationNo}</span>
      </Link>,
    ],
    [
      "Customer",
      <Link key="c" href={`/customers/${job.customer.id}`} className="hover:underline">
        {job.customer.name}
      </Link>,
    ],
    ["Odometer", job.odometerIn != null ? formatKm(job.odometerIn) : "—"],
    ["Fuel", job.fuelIn ? FUEL_LEVELS[job.fuelIn] : "—"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card hairline border-ui-border-base bg-ui-bg-base px-4 py-3">
      <dl className="flex flex-1 flex-wrap gap-x-6 gap-y-2">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="txt-compact-xsmall text-ui-fg-muted">{label}</dt>
            <dd className="txt-compact-small text-ui-fg-base">{value}</dd>
          </div>
        ))}
      </dl>
      {showStage && <Badge color={tag.color}>{tag.label}</Badge>}
    </div>
  );
}
