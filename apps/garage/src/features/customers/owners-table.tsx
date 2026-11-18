"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatINR, formatNumber, formatRelativeDate } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { vehicleTitle } from "@/features/vehicles/schemas";
import { CUSTOMER_TYPE_LABELS } from "./schemas";
import type { CustomerRow } from "./queries";

const col = columnHelper<CustomerRow>();

type Props = {
  rows: CustomerRow[];
  filtered: boolean;
  /** Vehicle registrations link to the vehicle page. */
  canViewVehicles: boolean;
  /** Shows Add Vehicle on each row and in the empty state. */
  canAddVehicle: boolean;
};

/**
 * Vehicles & Customers: one row per owner, their vehicles listed in the row (registration and
 * model, the first few, then "+ N more" to the customer). The row opens the customer.
 */
export function OwnersTable({ rows, filtered, canViewVehicles, canAddVehicle }: Props) {
  const router = useRouter();

  const columns: Columns<CustomerRow> = [
    col.accessor("name", {
      header: "Customer",
      cell: ({ row }) => (
        <div>
          <div className="txt-compact-small-plus">{row.original.name}</div>
          <div className="txt-compact-xsmall text-ui-fg-muted">
            <span className="font-mono">{row.original.code}</span> · {CUSTOMER_TYPE_LABELS[row.original.type]}
            {row.original.companyName ? ` · ${row.original.companyName}` : ""}
          </div>
        </div>
      ),
    }),
    col.accessor("phone", { header: "Mobile", cell: ({ row }) => <span className="txt-numeric whitespace-nowrap">{formatMobile(row.original.phone)}</span> }),
    col.accessor("ownedVehicles", {
      header: "Vehicles",
      cell: ({ row }) => {
        const { ownedVehicles: list, vehicles: count, id } = row.original;
        if (count === 0) return <span className="txt-compact-small text-ui-fg-muted">No vehicles</span>;
        const more = count - list.length;
        return (
          <ul className="flex flex-col gap-1">
            {list.map((v) => (
              <li key={v.id} className="flex items-baseline gap-2 txt-compact-small whitespace-nowrap">
                {canViewVehicles ? (
                  <Link href={`/vehicles/${v.id}`} className="font-mono text-ui-fg-interactive hover:underline">
                    {v.registrationNo}
                  </Link>
                ) : (
                  <span className="font-mono">{v.registrationNo}</span>
                )}
                <span className="truncate text-ui-fg-subtle">{vehicleTitle(v)}</span>
              </li>
            ))}
            {more > 0 && (
              <li>
                <Link href={`/customers/${id}`} className="txt-compact-xsmall text-ui-fg-interactive hover:underline">
                  + {formatNumber(more)} more
                </Link>
              </li>
            )}
          </ul>
        );
      },
    }),
    col.accessor("city", { header: "City", cell: ({ row }) => row.original.city ?? "—" }),
    col.accessor("lastVisit", {
      header: "Last Visit",
      cell: ({ row }) => <span className="whitespace-nowrap">{row.original.lastVisit ? formatRelativeDate(row.original.lastVisit) : "—"}</span>,
    }),
    col.accessor("lifetimeSpend", { header: "Lifetime Spend", cell: ({ row }) => <span className="txt-numeric">{formatINR(row.original.lifetimeSpend / 100)}</span> }),
    ...(canAddVehicle
      ? [
          col.display({
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            cell: ({ row }) => (
              <div className="flex justify-end">
                <Button size="small" variant="transparent" nativeButton={false} render={<Link href={`/vehicles/new?customer=${row.original.id}`} />}>
                  <Plus />
                  Add Vehicle
                  <span className="sr-only"> for {row.original.name}</span>
                </Button>
              </div>
            ),
          }),
        ]
      : []),
  ];

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/customers/${r.id}`)}
      caption="Customers and their vehicles"
      // Rows run to several lines when an owner has more than one vehicle, so every cell aligns to the top.
      meta={{
        name: { sortKey: "name", className: "align-top" },
        phone: { className: "align-top" },
        ownedVehicles: { className: "align-top" },
        city: { className: "align-top" },
        lastVisit: { sortKey: "visit", className: "align-top" },
        lifetimeSpend: { align: "right", className: "align-top" },
        actions: { className: "align-top" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={Users} title="No customers or vehicles match" description="Try a name, mobile number, customer code or registration." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Users}
            title="No customers or vehicles yet"
            description={canAddVehicle ? "Add a vehicle with its owner, or add them during check-in." : "Customers and their vehicles appear here once the front desk adds them."}
            action={
              canAddVehicle ? (
                <Button variant="secondary" nativeButton={false} render={<Link href="/vehicles/new" />}>
                  <Plus />
                  Add Vehicle & Owner
                </Button>
              ) : undefined
            }
          />
        )
      }
    />
  );
}
