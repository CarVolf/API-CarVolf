"use client";

import { useRouter } from "next/navigation";
import { ClipboardCheck } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { INSPECTION_TYPES } from "@bms-carvolf/core/config/checklists";
import { inspectionStatus, priorityTag } from "@bms-carvolf/core/config/status";
import type { InspectionListRow } from "@bms-carvolf/core/features/inspections/queries";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<InspectionListRow>();

const columns: Columns<InspectionListRow> = [
  col.accessor("number", { header: "Inspection No.", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.number}</span> }),
  col.accessor("jobNumber", { header: "Job ID", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.jobNumber}</span> }),
  col.accessor("registrationNo", {
    header: "Vehicle",
    cell: ({ row }) => (
      <div>
        <div className="font-mono text-sm font-medium whitespace-nowrap">{row.original.registrationNo}</div>
        <div className="text-xs text-muted-foreground">{row.original.vehicle}</div>
      </div>
    ),
  }),
  col.accessor("customer", { header: "Customer" }),
  col.accessor("inspector", { header: "Inspector", cell: ({ row }) => row.original.inspector ?? <span className="whitespace-nowrap text-muted-foreground">Not assigned</span> }),
  col.accessor("type", { header: "Type", cell: ({ row }) => <span className="whitespace-nowrap">{INSPECTION_TYPES[row.original.type]}</span> }),
  col.accessor("priority", {
    header: "Priority",
    cell: ({ row }) => {
      const t = priorityTag[row.original.priority];
      return <StatusBadge tone={t.color}>{t.label}</StatusBadge>;
    },
  }),
  col.accessor("issues", {
    header: "Issues",
    cell: ({ row }) => (
      <span title={`${row.original.issues} issue, ${row.original.attention} attention`}>
        {row.original.issues}
        {row.original.attention > 0 && <span className="text-muted-foreground"> +{row.original.attention}</span>}
      </span>
    ),
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => {
      const t = inspectionStatus[row.original.status];
      return <StatusBadge tone={t.color}>{t.label}</StatusBadge>;
    },
  }),
];

export function InspectionsTable({ rows, filtered }: { rows: InspectionListRow[]; filtered: boolean }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/inspections/${r.id}`)}
      caption="Inspections"
      meta={{
        number: { sortKey: "number" },
        customer: { className: "hidden lg:table-cell" },
        inspector: { className: "hidden xl:table-cell" },
        type: { className: "hidden xl:table-cell" },
        issues: { align: "right" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={ClipboardCheck} title="No inspections match" description="Try an inspection number, Job ID, customer or registration, or another status." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={ClipboardCheck} title="No inspections yet" description="Inspections start from Check-In with Send to Inspection." />
        )
      }
    />
  );
}
