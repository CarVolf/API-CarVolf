"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCheck, History } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { qcResult } from "@bms-carvolf/core/config/status";
import { formatAgo, formatDateTime } from "@bms-carvolf/utils/format";
import type { QcHistoryRow, QcQueueRow } from "@bms-carvolf/core/features/qc/queries";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { openInNewTab } from "@bms-carvolf/core/lib/new-tab";

const q = columnHelper<QcQueueRow>();

/** The queue shows "waiting since" relative to the server's render time, passed in as `now`. */
export function QcQueueTable({ rows, now }: { rows: QcQueueRow[]; now: string }) {
  const router = useRouter();
  const at = new Date(now);
  const columns: Columns<QcQueueRow> = [
    q.accessor("number", {
      header: "Job Card No.",
      cell: ({ row }) => (
        <Link href={`/qc/${row.original.id}`} className="font-mono whitespace-nowrap text-primary hover:underline">
          {row.original.number}
        </Link>
      ),
    }),
    q.accessor("vehicle", {
      header: "Vehicle",
      cell: ({ row }) => (
        <div className="min-w-40">
          <div>
            {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
          </div>
          <div className="text-xs text-muted-foreground">
            {row.original.customerName} · <span className="font-mono">{row.original.jobNumber}</span>
          </div>
        </div>
      ),
    }),
    q.accessor("engineer", { header: "Engineer", cell: ({ row }) => row.original.engineer ?? <span className="whitespace-nowrap text-muted-foreground">Not assigned</span> }),
    q.accessor("bay", { header: "Bay", cell: ({ row }) => row.original.bay ?? <span className="text-muted-foreground">—</span> }),
    q.accessor("waitingSince", {
      header: "Waiting Since",
      cell: ({ row }) => (
        <span className="whitespace-nowrap" title={formatDateTime(row.original.waitingSince)}>
          {formatAgo(row.original.waitingSince, at)}
        </span>
      ),
    }),
    q.accessor("attempt", {
      header: "Attempt",
      cell: ({ row }) => (
        <span className="tabular-nums whitespace-nowrap">
          {row.original.attempt}
          {row.original.attempt > 1 && <span className="text-xs text-muted-foreground"> · recheck</span>}
        </span>
      ),
    }),
  ];
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/qc/${r.id}`)}
      caption="Job cards waiting for QC"
      empty={<EmptyState icon={ClipboardCheck} title="Nothing waiting for QC" description="Job cards appear here when the technician marks work complete." />}
    />
  );
}

const h = columnHelper<QcHistoryRow>();

const historyColumns: Columns<QcHistoryRow> = [
  h.accessor("checkedAt", { header: "Checked", cell: ({ row }) => <span className="whitespace-nowrap">{formatDateTime(row.original.checkedAt)}</span> }),
  h.accessor("number", { header: "Job Card No.", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.number}</span> }),
  h.accessor("vehicle", {
    header: "Vehicle",
    cell: ({ row }) => (
      <div className="min-w-36">
        <div>{row.original.vehicle}</div>
        <div className="font-mono text-xs text-muted-foreground">{row.original.registrationNo}</div>
      </div>
    ),
  }),
  h.accessor("attempt", { header: "Attempt", cell: ({ row }) => <span className="tabular-nums">{row.original.attempt}</span> }),
  h.accessor("result", {
    header: "Result",
    cell: ({ row }) => {
      const tag = qcResult[row.original.result];
      return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
    },
  }),
  h.accessor("score", { header: "Score", cell: ({ row }) => <span className="tabular-nums">{row.original.score}</span> }),
  h.accessor("failedItems", {
    header: "Failed Items",
    cell: ({ row }) => (row.original.failedItems.length ? <span className="text-sm">{row.original.failedItems.join(", ")}</span> : <span className="text-muted-foreground">—</span>),
  }),
  h.accessor("inspector", { header: "Inspector", cell: ({ row }) => row.original.inspector ?? <span className="text-muted-foreground">—</span> }),
];

export function QcHistoryTable({ rows, filtered }: { rows: QcHistoryRow[]; filtered: boolean }) {
  return (
    <DataTable
      columns={historyColumns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => openInNewTab(`/job-sheets/${r.workOrderId}`)}
      caption="QC history"
      meta={{ checkedAt: { sortKey: "checked" }, attempt: { align: "right" }, score: { align: "right", sortKey: "score" } }}
      empty={
        filtered ? (
          <EmptyState icon={History} title="No QC checks match" description="Try a job card number, Job ID or registration number, or clear the filter." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={History} title="No QC checks yet" description="Every pass and fail is recorded here." />
        )
      }
    />
  );
}
