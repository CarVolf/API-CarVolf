"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CarFront, MoreVertical, Plus, Users } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@bms-carvolf/ui/dropdown-menu";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { markerColor } from "@bms-carvolf/core/config/status";
import { formatINR, formatNumber } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { vehicleTitle } from "@bms-carvolf/core/features/vehicles/schemas";
import { CUSTOMER_TYPE_LABELS } from "@bms-carvolf/core/features/customers/schemas";
import type { CustomerRow, OwnedVehicle } from "@bms-carvolf/core/features/customers/queries";

const col = columnHelper<CustomerRow>();

/** Registrations listed in the Vehicles column before "+ N more"; the open row shows them all. */
const REGISTRATIONS_SHOWN = 2;

type Props = {
  rows: CustomerRow[];
  filtered: boolean;
  /** Vehicle cards link to the vehicle page. */
  canViewVehicles: boolean;
  /** Add Vehicle in each row's menu, in the open row, and in the empty state. */
  canAddVehicle: boolean;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n === 1 ? "" : "s"}`;

/** Year and fuel, shown after the registration ("· 2021 · Diesel"). */
function vehicleFacts(v: OwnedVehicle) {
  return [v.year, v.fuel]
    .filter(Boolean)
    .map((fact) => ` · ${fact}`)
    .join("");
}

/** A customer's vehicles, shown when their row is open: one card per vehicle, then Add Vehicle. */
function OwnedVehicles({ row, canViewVehicles, canAddVehicle }: { row: CustomerRow; canViewVehicles: boolean; canAddVehicle: boolean }) {
  const card = "flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3";
  return (
    <ul aria-label={`Vehicles of ${row.name}`} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {row.ownedVehicles.map((v) => {
        const body = (
          <>
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <CarFront className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-foreground">{vehicleTitle(v)}</span>
              <span className="block truncate text-xs text-muted-foreground">
                <span className="font-mono">{v.registrationNo}</span>
                {vehicleFacts(v)}
              </span>
            </span>
          </>
        );
        return (
          <li key={v.id}>
            {canViewVehicles ? (
              <Link href={`/vehicles/${v.id}`} className={`${card} transition-colors duration-[120ms] ease-out hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}>
                {body}
              </Link>
            ) : (
              <div className={card}>{body}</div>
            )}
          </li>
        );
      })}
      {canAddVehicle && (
        <li>
          <Link
            href={`/vehicles/new?customer=${row.id}`}
            className="flex h-full min-h-[3.75rem] items-center justify-center gap-2 rounded-xl border border-dashed border-input p-3 text-sm font-medium text-muted-foreground transition-colors duration-[120ms] ease-out hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Plus aria-hidden className="size-4" />
            Add Vehicle<span className="sr-only"> for {row.name}</span>
          </Link>
        </li>
      )}
    </ul>
  );
}

/**
 * Vehicles & Customers: one row per customer. A row opens (chevron) to show their vehicles as
 * cards; clicking the rest of the row opens the customer. The ⋮ menu has the row's actions.
 */
export function OwnersTable({ rows, filtered, canViewVehicles, canAddVehicle }: Props) {
  const router = useRouter();

  const columns: Columns<CustomerRow> = [
    col.accessor("name", {
      header: "Customer",
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-xs font-medium text-muted-foreground">
            {initials(row.original.name)}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-foreground">{row.original.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {row.original.email ?? <span className="font-mono">{row.original.code}</span>}
            </div>
          </div>
        </div>
      ),
    }),
    col.accessor("phone", { header: "Mobile", cell: ({ row }) => <span className="tabular-nums whitespace-nowrap">{formatMobile(row.original.phone)}</span> }),
    col.accessor("vehicles", {
      header: "Vehicles",
      cell: ({ row }) => {
        const { vehicles: count, ownedVehicles: list } = row.original;
        if (count === 0) return <span className="text-sm text-muted-foreground">No vehicles</span>;
        const shown = list.slice(0, REGISTRATIONS_SHOWN).map((v) => v.registrationNo);
        const more = count - shown.length;
        return (
          <div className="min-w-0">
            <div className="text-sm font-medium text-foreground">{plural(count, "vehicle")}</div>
            <div className="truncate text-xs text-muted-foreground">
              <span className="font-mono">{shown.join(", ")}</span>
              {more > 0 && ` + ${formatNumber(more)} more`}
            </div>
          </div>
        );
      },
    }),
    col.accessor("type", { header: "Type", cell: ({ row }) => <StatusBadge tone={markerColor}>{CUSTOMER_TYPE_LABELS[row.original.type]}</StatusBadge> }),
    col.accessor("lifetimeSpend", { header: "Lifetime Spend", cell: ({ row }) => <span className="tabular-nums">{formatINR(row.original.lifetimeSpend / 100)}</span> }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label={`Actions for ${row.original.name}`}><MoreVertical /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => router.push(`/customers/${row.original.id}`)}>Open Customer</DropdownMenuItem>
              {canAddVehicle && <DropdownMenuItem onClick={() => router.push(`/vehicles/new?customer=${row.original.id}`)}>Add Vehicle</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    }),
  ];

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/customers/${r.id}`)}
      caption="Customers and their vehicles"
      expandable={{
        render: (r) => (r.vehicles > 0 || canAddVehicle ? <OwnedVehicles row={r} canViewVehicles={canViewVehicles} canAddVehicle={canAddVehicle} /> : null),
        label: (r, open) => `${open ? "Hide" : "Show"} vehicles of ${r.name}`,
      }}
      meta={{
        name: { sortKey: "name", className: "max-w-72" },
        vehicles: { className: "max-w-64" },
        lifetimeSpend: { align: "right" },
        actions: { className: "w-16" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={Users} title="No customers or vehicles match" description="Try a name, mobile number, customer code or registration." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Users}
            title="No customers or vehicles yet"
            description={canAddVehicle ? "Add a customer with their vehicle, or during check-in." : "Customers and their vehicles appear here once the front desk adds them."}
            action={
              canAddVehicle ? (
                <Button variant="outline" asChild><Link href="/vehicles/new"><Plus />Add Customer & Vehicle</Link></Button>
              ) : undefined
            }
          />
        )
      }
    />
  );
}
