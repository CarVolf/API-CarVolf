"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Car, ScanLine } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { formatDateTime, formatINR } from "@bms-carvolf/utils/format";
import { type DeliveryTab } from "@bms-carvolf/core/features/delivery/schemas";
import type { DeliveryRow } from "@bms-carvolf/core/features/delivery/queries";
import { billState, deliveryStatus } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { Button } from "@bms-carvolf/ui/button";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

const col = columnHelper<DeliveryRow>();

const columns: Columns<DeliveryRow> = [
  col.accessor("jobNumber", { header: "Job ID", cell: ({ row }) => <span className="font-mono whitespace-nowrap">{row.original.jobNumber}</span> }),
  col.accessor("customerName", {
    header: "Customer & Vehicle",
    cell: ({ row }) => (
      <div className="min-w-40">
        <div>{row.original.customerName}</div>
        <div className="text-xs text-muted-foreground">
          {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
        </div>
      </div>
    ),
  }),
  col.accessor("bill", {
    header: "Bill",
    cell: ({ row }) => {
      const tag = billState[row.original.bill];
      const due = row.original.balance;
      return (
        <div className="flex flex-col items-start gap-0.5">
          <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>
          {due != null && due > 0 && <span className="text-xs tabular-nums text-muted-foreground">{formatINR(due / 100)} due</span>}
        </div>
      );
    },
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => {
      const tag = deliveryStatus[row.original.status];
      return (
        <div className="flex flex-col items-start gap-0.5">
          <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>
          {row.original.gatePassNumber && <span className="font-mono text-xs text-muted-foreground">{row.original.gatePassNumber}</span>}
        </div>
      );
    },
  }),
  col.accessor("readyAt", {
    header: "Ready Since",
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {row.original.readyAt ? formatDateTime(row.original.readyAt) : <span className="text-muted-foreground">—</span>}
        {row.original.deliveredAt && <span className="block text-xs text-muted-foreground">Delivered {formatDateTime(row.original.deliveredAt)}</span>}
      </span>
    ),
  }),
];

/** Row action while a pass waits at the gate: open the Gate View on that pass. */
const gateColumn = col.display({
  id: "actions",
  header: () => <span className="sr-only">Actions</span>,
  cell: ({ row }) =>
    row.original.status === "gate_pass_issued" && row.original.gatePassNumber ? (
      <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="outline" asChild>
          <Link href={`/delivery/gate?gp=${encodeURIComponent(row.original.gatePassNumber)}`} {...NEW_TAB}>
            <ScanLine />
            Open Gate View
          </Link>
        </Button>
      </div>
    ) : null,
});

const EMPTY: Record<DeliveryTab, { title: string; description: string }> = {
  ready: { title: "No vehicles waiting for delivery", description: "A vehicle appears here once its Job Card is completed and its bill is paid or allowed Pay Later." },
  gate_pass_issued: { title: "No gate passes waiting at the gate", description: "Issue a gate pass from a vehicle that's ready for delivery." },
  all: { title: "No deliveries at this branch", description: "A vehicle appears here once its Job Card is completed and its bill is paid or allowed Pay Later." },
};

export function DeliveryTable({ rows, filtered, tab, canGate }: { rows: DeliveryRow[]; filtered: boolean; tab: DeliveryTab; canGate: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const open = (jobId: string) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set("open", jobId);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };
  return (
    <DataTable
      columns={canGate && tab !== "ready" ? [...columns, gateColumn] : columns}
      data={rows}
      getRowId={(r) => r.jobId}
      onRowClick={(r) => open(r.jobId)}
      caption="Vehicle deliveries"
      meta={{ jobNumber: { sortKey: "job" }, readyAt: { sortKey: "ready" } }}
      empty={
        filtered ? (
          <EmptyState icon={Car} title="No deliveries match" description="Try a Job ID, job card number, gate pass number, registration or customer name." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={Car} title={EMPTY[tab].title} description={EMPTY[tab].description} />
        )
      }
    />
  );
}
