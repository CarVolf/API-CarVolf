"use client";

import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { workOrderStatus } from "@/config/status";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import type { JobSheetRow } from "./queries";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<JobSheetRow>();

const columns: Columns<JobSheetRow> = [
  col.accessor("number", { header: "WO No.", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.number}</span> }),
  col.accessor("jobNumber", { header: "Job ID", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.jobNumber}</span> }),
  col.accessor("customerName", {
    header: "Customer & Vehicle",
    cell: ({ row }) => (
      <div className="min-w-40">
        <div>{row.original.customerName}</div>
        <div className="txt-compact-xsmall text-ui-fg-muted">
          {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
        </div>
      </div>
    ),
  }),
  col.accessor("engineer", { header: "Engineer", cell: ({ row }) => row.original.engineer ?? <span className="whitespace-nowrap text-ui-fg-muted">Not assigned</span> }),
  col.accessor("bay", { header: "Bay", cell: ({ row }) => row.original.bay ?? <span className="text-ui-fg-muted">—</span> }),
  col.accessor("startedAt", {
    header: "Started",
    cell: ({ row }) => <span className="whitespace-nowrap">{row.original.startedAt ? formatDateTime(row.original.startedAt) : <span className="text-ui-fg-muted">Not started</span>}</span>,
  }),
  col.accessor("expectedDeliveryAt", {
    header: "Expected",
    cell: ({ row }) =>
      row.original.expectedDeliveryAt ? (
        <span className={row.original.overdue ? "whitespace-nowrap text-ui-fg-error" : "whitespace-nowrap"}>
          {formatDate(row.original.expectedDeliveryAt)}
          {row.original.overdue && <span className="block txt-compact-xsmall">Overdue</span>}
        </span>
      ) : (
        <span className="text-ui-fg-muted">—</span>
      ),
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => {
      const tag = workOrderStatus[row.original.status];
      return <Badge color={tag.color}>{tag.label}</Badge>;
    },
  }),
  col.accessor("estimatedTotal", { header: "Est. Total", cell: ({ row }) => <span className="txt-numeric whitespace-nowrap">{formatINR(row.original.estimatedTotal / 100)}</span> }),
];

export function JobSheetsTable({ rows, filtered, mine, canCreate = false }: { rows: JobSheetRow[]; filtered: boolean; mine: boolean; canCreate?: boolean }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/job-sheets/${r.id}`)}
      caption="Service Orders"
      meta={{
        number: { sortKey: "number" },
        startedAt: { sortKey: "started" },
        expectedDeliveryAt: { sortKey: "expected" },
        estimatedTotal: { align: "right", sortKey: "total" },
      }}
      empty={
        filtered ? (
          <EmptyState
            icon={Wrench}
            title={mine ? "None of your Service Orders match" : "No Service Orders match"}
            description="Try a WO number, Job ID, registration number or customer name, or clear the filters." action={<ClearFiltersButton />}
          />
        ) : (
          <EmptyState
            icon={Wrench}
            title="No Service Orders here"
            description={canCreate ? "Use Create Service Order for a vehicle in the workshop. Completed inspections and approved estimates open one too." : "A Service Order opens when one is created, an inspection is completed or an estimate is approved."}
          />
        )
      }
    />
  );
}
