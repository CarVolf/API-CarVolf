"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Car } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatRelativeDate } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { FUEL_LABELS, vehicleTitle } from "./schemas";
import type { VehicleRow } from "./queries";
import { vehicleStatus } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { Button } from "@/components/ui/button";

const col = columnHelper<VehicleRow>();

const buildColumns = (linkOwner: boolean): Columns<VehicleRow> => [
  col.accessor("registrationNo", {
    header: "Registration",
    cell: ({ row }) => <span className="font-mono txt-compact-small-plus">{row.original.registrationNo}</span>,
  }),
  col.accessor("model", { header: "Vehicle", cell: ({ row }) => vehicleTitle(row.original) }),
  col.accessor("year", { header: "Year", cell: ({ row }) => row.original.year ?? "—" }),
  col.accessor("fuel", { header: "Fuel", cell: ({ row }) => (row.original.fuel ? FUEL_LABELS[row.original.fuel] : "—") }),
  col.accessor("ownerName", {
    header: "Owner",
    cell: ({ row }) => (
      <div>
        {linkOwner ? (
        <Link
          href={`/customers/${row.original.ownerId}`}
          className="txt-compact-small-plus text-ui-fg-interactive hover:underline"
        >
          {row.original.ownerName}
        </Link>
        ) : (
          <span className="txt-compact-small-plus">{row.original.ownerName}</span>
        )}
        <div className="txt-compact-xsmall text-ui-fg-muted txt-numeric">{formatMobile(row.original.ownerPhone)}</div>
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
      return <Badge color={tag.color}>{tag.label}</Badge>;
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
                <Button variant="secondary" nativeButton={false} render={<Link href="/vehicles/new" />}>
                  Add Vehicle
                </Button>
              ) : undefined
            }
          />
        )
      }
    />
  );
}
