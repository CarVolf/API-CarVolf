"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SelectInput } from "@/components/forms/fields";
import { ALL_BRANCHES, DEFAULT_PERIOD, OVERVIEW_PERIOD_LABELS, OVERVIEW_PERIODS, type OverviewPeriod } from "@bms-carvolf/core/features/overview/periods";

/**
 * Period and branch, bound to ?period= and ?branch=. The branch list is only the person's
 * visible branches (plus All Branches when there is more than one); the server re-checks.
 */
export function OverviewFilters({
  period,
  branch,
  activeBranchId,
  branches,
}: {
  period: OverviewPeriod;
  branch: string;
  activeBranchId: string;
  branches: { id: string; name: string }[];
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
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-48">
        <SelectInput
          aria-label="Period"
          value={period}
          options={OVERVIEW_PERIODS.map((p) => ({ value: p, label: OVERVIEW_PERIOD_LABELS[p] }))}
          onChange={(v) => set("period", v, DEFAULT_PERIOD)}
        />
      </div>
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
