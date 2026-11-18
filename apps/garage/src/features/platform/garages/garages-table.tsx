"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatDate, formatNumber } from "@/lib/format";
import { CYCLE_LABELS } from "@/features/subscription/rules";
import { GarageActionsMenu } from "./garage-actions";
import type { ConsolePlan, GarageRow } from "./queries";
import { garageStatus } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const col = columnHelper<GarageRow>();

export function GaragesTable({ rows, plans, filtered }: { rows: GarageRow[]; plans: ConsolePlan[]; filtered: boolean }) {
  const router = useRouter();
  const columns = useMemo<Columns<GarageRow>>(
    () => [
      col.accessor("name", {
        header: "Garage",
        cell: ({ row }) => (
          <div>
            <div className="txt-compact-small-plus">{row.original.name}</div>
            <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{row.original.code}</div>
          </div>
        ),
      }),
      col.accessor("ownerName", {
        header: "Owner",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="txt-compact-small">{row.original.ownerName ?? "—"}</div>
            {row.original.ownerEmail && <div className="truncate txt-compact-xsmall text-ui-fg-muted">{row.original.ownerEmail}</div>}
          </div>
        ),
      }),
      col.accessor("city", {
        header: "Location",
        cell: ({ row }) => [row.original.city, row.original.state].filter(Boolean).join(", ") || "—",
      }),
      col.accessor("planName", {
        header: "Plan",
        cell: ({ row }) =>
          row.original.planName ? (
            <span>
              {row.original.planName}
              {row.original.cycle && <span className="text-ui-fg-muted"> · {CYCLE_LABELS[row.original.cycle]}</span>}
            </span>
          ) : (
            <span className="text-ui-fg-muted">No live plan</span>
          ),
      }),
      col.accessor("status", {
        header: "Status",
        cell: ({ row }) => {
          const t = garageStatus[row.original.status];
          return <Badge color={t.color}>{t.label}</Badge>;
        },
      }),
      col.accessor("vehicles", { header: "Vehicles", cell: ({ row }) => <span className="txt-numeric">{formatNumber(row.original.vehicles)}</span> }),
      col.accessor("createdAt", { header: "Joined", cell: ({ row }) => formatDate(row.original.createdAt) }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <GarageActionsMenu garage={row.original} plans={plans} />
          </div>
        ),
      }),
    ],
    [plans],
  );
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/admin/garages/${r.id}`)}
      caption="Garages"
      meta={{
        name: { sortKey: "name" },
        status: { sortKey: "status" },
        vehicles: { align: "right", sortKey: "vehicles" },
        createdAt: { sortKey: "joined" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={Building2} title="No garages match" description="Try a garage name, code, GSTIN or owner email, or clear the filters." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Building2}
            title="No garages yet"
            description="Onboard the first garage with its owner, plan and primary branch."
            action={
              <Button variant="secondary" nativeButton={false} render={<Link href="/admin/garages/new" />}>
                Add Garage
              </Button>
            }
          />
        )
      }
    />
  );
}
