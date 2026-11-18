"use client";

import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatDate, formatINR } from "@/lib/format";
import { EstimateStatusBadge } from "./status-badge";
import type { EstimateListRow } from "./queries";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const col = columnHelper<EstimateListRow>();

const columns: Columns<EstimateListRow> = [
  col.accessor("number", {
    header: "Estimate No.",
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        <span className="font-mono">{row.original.number}</span>
        {row.original.version > 1 && <span className="ml-1 txt-compact-xsmall text-ui-fg-muted">v{row.original.version}</span>}
      </span>
    ),
  }),
  col.accessor("jobNumber", { header: "Job ID", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.jobNumber}</span> }),
  col.accessor("customerName", {
    header: "Customer & Vehicle",
    cell: ({ row }) => (
      <div className="min-w-0">
        <div>{row.original.customerName}</div>
        <div className="txt-compact-xsmall text-ui-fg-muted">
          {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
        </div>
      </div>
    ),
  }),
  col.accessor("labour", { header: "Labour", cell: ({ row }) => formatINR(row.original.labour / 100) }),
  col.accessor("parts", { header: "Parts", cell: ({ row }) => formatINR(row.original.parts / 100) }),
  col.accessor("total", { header: "Total", cell: ({ row }) => formatINR(row.original.total / 100) }),
  col.accessor("display", { header: "Status", cell: ({ row }) => <EstimateStatusBadge status={row.original.display} /> }),
  col.accessor("validUntil", {
    header: "Valid Until",
    cell: ({ row }) => <span className="whitespace-nowrap">{row.original.validUntil ? formatDate(row.original.validUntil) : "—"}</span>,
  }),
];

export function EstimatesTable({ rows, filtered, canCreate }: { rows: EstimateListRow[]; filtered: boolean; canCreate: boolean }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/estimates/${r.id}`)}
      caption="Estimates"
      meta={{
        number: { sortKey: "number" },
        labour: { align: "right" },
        parts: { align: "right" },
        total: { align: "right", sortKey: "total" },
        validUntil: { sortKey: "valid" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={FileText} title="No estimates match" description="Try an estimate number, Job ID, customer, mobile or registration, or clear the status filter." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={FileText}
            title="No estimates yet"
            description={canCreate ? "Create one for a checked-in vehicle, or use Send to Estimate on the check-in." : "Estimates appear here once service advisors raise them."}
            action={
              canCreate ? (
                <Button variant="secondary" nativeButton={false} render={<Link href="/estimates/new" />}>
                  Create Estimate
                </Button>
              ) : undefined
            }
          />
        )
      }
    />
  );
}
