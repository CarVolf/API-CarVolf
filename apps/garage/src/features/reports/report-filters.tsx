"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";
import { ALL_BRANCHES, DEFAULT_PERIOD, OVERVIEW_PERIOD_LABELS, OVERVIEW_PERIODS, type OverviewPeriod } from "@bms-carvolf/core/features/overview/periods";

/**
 * Period and branch for a report, bound to ?period= and ?branch=. Stock Valuation is a
 * snapshot of today, so it shows the branch only. The server re-checks the branch.
 */
export function ReportFilters({
  period,
  branch,
  activeBranchId,
  branches,
  periodic,
}: {
  period: OverviewPeriod;
  branch: string;
  activeBranchId: string;
  branches: { id: string; name: string }[];
  periodic: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== fallback) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  if (!periodic && branches.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {periodic && (
        <div className="w-48">
          <SelectInput
            aria-label="Period"
            value={period}
            options={OVERVIEW_PERIODS.map((p) => ({ value: p, label: OVERVIEW_PERIOD_LABELS[p] }))}
            onChange={(v) => set("period", v, DEFAULT_PERIOD)}
          />
        </div>
      )}
      {branches.length > 1 && (
        <div className="w-48">
          <SelectInput
            aria-label="Branch"
            value={branch}
            options={[{ value: ALL_BRANCHES, label: "All Branches" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            onChange={(v) => set("branch", v, activeBranchId)}
          />
        </div>
      )}
    </div>
  );
}
