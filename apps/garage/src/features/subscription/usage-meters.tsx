import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PlanLimits, Usage } from "./rules";

type Row = { label: string; used: number; limit?: number | null; note?: string };

/** Usage against plan limits. A bar only where the plan sets a limit; over-limit rows say so in words. */
export function UsageMeters({ usage, limits }: { usage: Usage; limits: PlanLimits | null }) {
  const rows: Row[] = [
    { label: "Vehicles This Month", used: usage.vehiclesThisMonth, limit: limits?.maxVehiclesPerMonth, note: "Check-ins since the 1st" },
    { label: "Branches", used: usage.branches, limit: limits?.maxBranches, note: "Active" },
    { label: "Staff", used: usage.staff, limit: limits?.maxStaff, note: "Active, with or without a login" },
    { label: "Job Sheets This Month", used: usage.jobSheetsThisMonth },
    { label: "Vehicles", used: usage.vehicles, note: "On record" },
    { label: "Customers", used: usage.customers, note: "On record" },
  ];
  return (
    <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {rows.map((r, idx) => {
        const limited = r.limit != null;
        const over = limited && r.used > r.limit!;
        const pct = limited ? Math.min(100, r.limit! === 0 ? 100 : Math.round((r.used / r.limit!) * 100)) : 0;
        return (
          <li key={r.label} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="txt-compact-small-plus text-ui-fg-base">{r.label}</span>
              <span className={cn("txt-compact-small txt-numeric", over ? "text-ui-fg-error" : "text-ui-fg-subtle")}>
                {formatNumber(r.used)}
                {limited ? ` of ${formatNumber(r.limit!)}` : limits && r.limit === null ? " · no limit" : ""}
              </span>
            </div>
            {limited && (
              <div
                className="h-1.5 overflow-hidden rounded-full bg-ui-bg-component"
                role="meter"
                aria-label={r.label}
                aria-valuemin={0}
                aria-valuemax={r.limit!}
                aria-valuenow={r.used}
              >
                <div className={cn("cv-grow-x h-full rounded-full", over ? "bg-ui-fg-error" : pct >= 80 ? "bg-ui-tag-orange-icon" : "bg-ui-bg-interactive")} style={{ width: `${pct}%`, ["--cv-i" as string]: idx }} />
              </div>
            )}
            {(r.note || over) && <span className={cn("txt-compact-xsmall", over ? "text-ui-fg-error" : "text-ui-fg-muted")}>{over ? "Over the plan limit" : r.note}</span>}
          </li>
        );
      })}
    </ul>
  );
}
