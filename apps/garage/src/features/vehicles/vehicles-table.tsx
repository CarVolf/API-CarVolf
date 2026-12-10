"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Car } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatRelativeDate } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { vehicleTitle } from "@bms-carvolf/core/features/vehicles/schemas";
import type { VehicleRow } from "@bms-carvolf/core/features/vehicles/queries";
import { vehicleStatus } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { Button } from "@bms-carvolf/ui/button";

const col = columnHelper<VehicleRow>();

const buildColumns = (linkOwner: boolean): Columns<VehicleRow> => [
  col.accessor("registrationNo", {
    header: "Registration",
    cell: ({ row }) => <span className="font-mono text-sm font-medium">{row.original.registrationNo}</span>,
  }),
  col.accessor("model", { header: "Vehicle", cell: ({ row }) => vehicleTitle(row.original) }),
  col.accessor("year", { header: "Year", cell: ({ row }) => row.original.year ?? "—" }),
  col.accessor("fuel", { header: "Fuel", cell: ({ row }) => row.original.fuelName ?? row.original.fuel ?? "—" }),
  col.accessor("ownerName", {
    header: "Owner",
    cell: ({ row }) => (
      <div>
        {linkOwner ? (
        <Link
          href={`/customers/${row.original.ownerId}`}
          className="text-sm font-medium text-primary hover:underline"
        >
          {row.original.ownerName}
        </Link>
        ) : (
          <span className="text-sm font-medium">{row.original.ownerName}</span>
        )}
        <div className="text-xs text-muted-foreground tabular-nums">{formatMobile(row.original.ownerPhone)}</div>
      </div>
    ),
  }),
  col.accessor("lastService", {
    header: "Last Service",
    cell: ({ row }) => (row.original.lastService ? formatRelativeDate(row.original.lastService) : "—"),
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => {
      const tag = vehicleStatus[row.original.status];
      return <StatusBadge tone={tag.color}>{tag.label}</StatusBadge>;
    },
  }),
];

export function VehiclesTable({
  rows,
  filtered,
  canCreate,
  canViewCustomers,
}: {
  rows: VehicleRow[];
  filtered: boolean;
  canCreate: boolean;
  canViewCustomers: boolean;
}) {
  const router = useRouter();
  const columns = useMemo(() => buildColumns(canViewCustomers), [canViewCustomers]);
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/vehicles/${r.id}`)}
      caption="Vehicles"
      meta={{
        registrationNo: { sortKey: "registration" },
        year: { sortKey: "year", align: "right" },
        lastService: { sortKey: "service" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={Car} title="No vehicles match" description="Try a registration, make, model, owner name or mobile number." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Car}
            title="No vehicles yet"
            description={canCreate ? "Add a vehicle here, or from a customer's profile." : "Vehicles appear here once the front desk adds them."}
            action={
              canCreate ? (
                <Button variant="outline" asChild><Link href="/vehicles/new">Add Vehicle</Link></Button>
              ) : undefined
            }
          />
        )
      }
    />
  );
}
