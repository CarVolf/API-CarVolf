"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CarFront, MoreVertical, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { markerColor } from "@/config/status";
import { formatINR, formatNumber } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { FUEL_LABELS, vehicleTitle } from "@/features/vehicles/schemas";
import { CUSTOMER_TYPE_LABELS } from "./schemas";
import type { CustomerRow, OwnedVehicle } from "./queries";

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
  return [v.year, v.fuel ? FUEL_LABELS[v.fuel as keyof typeof FUEL_LABELS] : null]
    .filter(Boolean)
    .map((fact) => ` · ${fact}`)
    .join("");
}

/** A customer's vehicles, shown when their row is open: one card per vehicle, then Add Vehicle. */
function OwnedVehicles({ row, canViewVehicles, canAddVehicle }: { row: CustomerRow; canViewVehicles: boolean; canAddVehicle: boolean }) {
  const card = "flex min-w-0 items-center gap-3 rounded-card hairline border-ui-border-base bg-ui-bg-base p-3";
  return (
    <ul aria-label={`Vehicles of ${row.name}`} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {row.ownedVehicles.map((v) => {
        const body = (
          <>
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-inner bg-ui-bg-component text-ui-fg-subtle">
              <CarFront className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate txt-compact-small-plus text-ui-fg-base">{vehicleTitle(v)}</span>
              <span className="block truncate txt-compact-xsmall text-ui-fg-subtle">
                <span className="font-mono">{v.registrationNo}</span>
                {vehicleFacts(v)}
              </span>
            </span>
          </>
        );
        return (
          <li key={v.id}>
            {canViewVehicles ? (
              <Link href={`/vehicles/${v.id}`} className={`${card} transition-colors duration-[120ms] ease-standard hover:bg-ui-bg-base-hover focus-visible:ring-2 focus-visible:ring-ui-border-interactive focus-visible:outline-none`}>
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
            className="flex h-full min-h-[3.75rem] items-center justify-center gap-2 rounded-card border border-dashed border-ui-border-strong p-3 txt-compact-small-plus text-ui-fg-subtle transition-colors duration-[120ms] ease-standard hover:bg-ui-bg-base hover:text-ui-fg-base focus-visible:ring-2 focus-visible:ring-ui-border-interactive focus-visible:outline-none"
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
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full hairline border-ui-border-base bg-ui-bg-subtle txt-compact-xsmall-plus text-ui-fg-subtle">
            {initials(row.original.name)}
          </span>
          <div className="min-w-0">
            <div className="truncate txt-compact-small-plus text-ui-fg-base">{row.original.name}</div>
            <div className="truncate txt-compact-xsmall text-ui-fg-muted">
              {row.original.email ?? <span className="font-mono">{row.original.code}</span>}
            </div>
          </div>
        </div>
      ),
    }),
    col.accessor("phone", { header: "Mobile", cell: ({ row }) => <span className="txt-numeric whitespace-nowrap">{formatMobile(row.original.phone)}</span> }),
    col.accessor("vehicles", {
      header: "Vehicles",
      cell: ({ row }) => {
        const { vehicles: count, ownedVehicles: list } = row.original;
        if (count === 0) return <span className="txt-compact-small text-ui-fg-muted">No vehicles</span>;
        const shown = list.slice(0, REGISTRATIONS_SHOWN).map((v) => v.registrationNo);
        const more = count - shown.length;
        return (
          <div className="min-w-0">
            <div className="txt-compact-small-plus text-ui-fg-base">{plural(count, "vehicle")}</div>
            <div className="truncate txt-compact-xsmall text-ui-fg-subtle">
              <span className="font-mono">{shown.join(", ")}</span>
              {more > 0 && ` + ${formatNumber(more)} more`}
            </div>
          </div>
        );
      },
    }),
    col.accessor("type", { header: "Type", cell: ({ row }) => <Badge color={markerColor}>{CUSTOMER_TYPE_LABELS[row.original.type]}</Badge> }),
    col.accessor("lifetimeSpend", { header: "Lifetime Spend", cell: ({ row }) => <span className="txt-numeric">{formatINR(row.original.lifetimeSpend / 100)}</span> }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="secondary" size="icon" aria-label={`Actions for ${row.original.name}`} />}>
              <MoreVertical />
            </DropdownMenuTrigger>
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
