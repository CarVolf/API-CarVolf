"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CarFront } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { JOB_SOURCES } from "@bms-carvolf/core/config/checklists";
import { jobStage } from "@bms-carvolf/core/config/status";
import { formatAgo } from "@bms-carvolf/utils/format";
import { cn } from "@bms-carvolf/ui/utils";
import type { CheckInRow } from "@bms-carvolf/core/features/check-in/queries";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<CheckInRow>();

export function CheckInTable({ rows, now, selectedId, filtered, canCreate }: { rows: CheckInRow[]; now: string; selectedId: string | null; filtered: boolean; canCreate: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const hrefFor = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      next.set("job", id);
      return `${pathname}?${next.toString()}`;
    },
    [params, pathname],
  );

  const columns: Columns<CheckInRow> = useMemo(() => {
    const at = new Date(now);
    return [
      col.accessor("jobNumber", {
        header: "Job ID",
        cell: ({ row }) => (
          <Link
            href={hrefFor(row.original.id)}
            replace
            scroll={false}
            aria-current={row.original.id === selectedId ? "true" : undefined}
            className={cn("font-mono whitespace-nowrap hover:underline", row.original.id === selectedId && "font-semibold text-primary")}
          >
            {row.original.jobNumber}
          </Link>
        ),
      }),
      col.accessor("customer", {
        header: "Customer & Vehicle",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="text-sm font-medium">{row.original.customer}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
            </div>
          </div>
        ),
      }),
      col.accessor("complaint", {
        header: "Complaint",
        cell: ({ row }) => <span className="line-clamp-2 max-w-64 text-sm text-muted-foreground">{row.original.complaint ?? "—"}</span>,
      }),
      col.accessor("source", { header: "Source", cell: ({ row }) => <span className="whitespace-nowrap">{JOB_SOURCES[row.original.source]}</span> }),
      col.accessor("checkedInAt", {
        header: "Checked In",
        cell: ({ row }) => (
          <time dateTime={row.original.checkedInAt} className="whitespace-nowrap">
            {formatAgo(row.original.checkedInAt, at)}
          </time>
        ),
      }),
      col.accessor("stage", {
        header: "Status",
        cell: ({ row }) => {
          const t = jobStage[row.original.stage];
          return <StatusBadge tone={t.color}>{t.label}</StatusBadge>;
        },
      }),
    ];
  }, [now, selectedId, hrefFor]);

  const select = (r: CheckInRow) => router.replace(hrefFor(r.id), { scroll: false });

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={select}
      caption="Checked-in vehicles"
      meta={{ complaint: { className: "hidden md:table-cell" }, source: { className: "hidden xl:table-cell" } }}
      empty={
        filtered ? (
          <EmptyState icon={CarFront} title="No jobs match" description="Try a Job ID, customer name, mobile number or registration, or another tab." action={<ClearFiltersButton keep={[]} />} />
        ) : (
          <EmptyState
            icon={CarFront}
            title="No vehicles checked in"
            description={canCreate ? "Check in the next vehicle to start its Job ID." : "Vehicles appear here once the front desk checks them in."}
          />
        )
      }
    />
  );
}
