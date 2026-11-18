"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { RWR_REASONS } from "@/config/checklists";
import { formatAgo, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RwrRow } from "./queries";
import { FOLLOW_UP_LABELS, RWR_STAGE_LABELS } from "./schemas";
import { rwrCaseStatus } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<RwrRow>();

export function RwrTable({ rows, now, selectedId, filtered }: { rows: RwrRow[]; now: string; selectedId: string | null; filtered: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const hrefFor = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      next.set("case", id);
      return `${pathname}?${next.toString()}`;
    },
    [params, pathname],
  );

  const columns: Columns<RwrRow> = useMemo(() => {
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
            className={cn("font-mono whitespace-nowrap hover:underline", row.original.id === selectedId && "font-semibold text-ui-fg-interactive")}
          >
            {row.original.jobNumber}
          </Link>
        ),
      }),
      col.accessor("customer", {
        header: "Customer & Vehicle",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="txt-compact-small-plus">{row.original.customer}</div>
            <div className="txt-compact-xsmall text-ui-fg-muted">
              {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
            </div>
          </div>
        ),
      }),
      col.accessor("reason", { header: "Reason", cell: ({ row }) => <span className="whitespace-nowrap">{RWR_REASONS[row.original.reason]}</span> }),
      col.accessor("stage", { header: "Stage", cell: ({ row }) => <span className="whitespace-nowrap">{RWR_STAGE_LABELS[row.original.stage]}</span> }),
      col.accessor("raisedAt", {
        header: "Raised",
        cell: ({ row }) => (
          <time dateTime={row.original.raisedAt} className="whitespace-nowrap">
            {formatAgo(row.original.raisedAt, at)}
          </time>
        ),
      }),
      col.accessor("followUpStatus", {
        header: "Follow-up",
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div>{FOLLOW_UP_LABELS[row.original.followUpStatus]}</div>
            {row.original.followUpStatus === "returned" && row.original.returnedJobNumber ? (
              <div className="txt-compact-xsmall text-ui-fg-muted">
                as <span className="font-mono">{row.original.returnedJobNumber}</span>
              </div>
            ) : row.original.followUpAt ? (
              <div className="txt-compact-xsmall text-ui-fg-muted">{formatDate(row.original.followUpAt)}</div>
            ) : null}
          </div>
        ),
      }),
      col.display({
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const t = rwrCaseStatus[row.original.handedBackAt ? "handed_back" : "awaiting"];
          return <Badge color={t.color}>{t.label}</Badge>;
        },
      }),
    ];
  }, [now, selectedId, hrefFor]);

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.replace(hrefFor(r.id), { scroll: false })}
      caption="Vehicles returned without repair"
      meta={{ stage: { className: "hidden lg:table-cell" }, raisedAt: { className: "hidden md:table-cell" }, followUpStatus: { className: "hidden md:table-cell" } }}
      empty={
        filtered ? (
          <EmptyState icon={Undo2} title="No cases match" description="Try another period, tab or reason, or search by Job ID, customer, mobile or registration." action={<ClearFiltersButton keep={[]} />} />
        ) : (
          <EmptyState icon={Undo2} title="No vehicles returned without repair" description="Cases appear here when a job is marked RWR from Check-In, an inspection, an estimate or a job sheet." />
        )
      }
    />
  );
}
