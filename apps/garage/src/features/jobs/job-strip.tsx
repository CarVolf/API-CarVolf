import Link from "next/link";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { jobStage } from "@bms-carvolf/core/config/status";
import { FUEL_LEVELS } from "@bms-carvolf/core/config/checklists";
import { formatKm } from "@bms-carvolf/utils/format";
import type { JobSummary } from "@bms-carvolf/core/features/jobs/queries";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

/**
 * One-line visit header shared by inspection, estimate and job card pages:
 * Job ID · vehicle · customer · odometer · fuel · stage.
 */
export function JobStrip({ job, showStage = true }: { job: JobSummary; showStage?: boolean }) {
  const tag = jobStage[job.stage];
  const items: [string, React.ReactNode][] = [
    ["Job ID", <span key="j" className="font-mono">{job.jobNumber}</span>],
    [
      "Vehicle",
      <Link key="v" href={`/vehicles/${job.vehicle.id}`} {...NEW_TAB} className="hover:underline">
        {job.vehicle.make} {job.vehicle.model} · <span className="font-mono">{job.vehicle.registrationNo}</span>
      </Link>,
    ],
    [
      "Customer",
      <Link key="c" href={`/customers/${job.customer.id}`} {...NEW_TAB} className="hover:underline">
        {job.customer.name}
      </Link>,
    ],
    ["Odometer", job.odometerIn != null ? formatKm(job.odometerIn) : "—"],
    ["Fuel", job.fuelIn ? FUEL_LEVELS[job.fuelIn] : "—"],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card px-5 py-3">
      <dl className="flex flex-1 flex-wrap gap-x-6 gap-y-2">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {showStage && <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>}
    </div>
  );
}
