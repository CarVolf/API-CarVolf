"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatMobile } from "@/lib/validation";
import { paymentTermsLabel } from "./schemas";
import type { SupplierRow } from "./queries";
import { activeState, markerColor } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<SupplierRow>();

function buildColumns(canCreatePo: boolean): Columns<SupplierRow> {
  return [
    col.accessor("name", {
      header: "Supplier",
      cell: ({ row }) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="txt-compact-small-plus">{row.original.name}</span>
            {row.original.isDefault && <Badge color={markerColor}>Default</Badge>}
            {!row.original.isActive && <Badge color={activeState.inactive.color}>{activeState.inactive.label}</Badge>}
          </div>
          <div className="txt-compact-xsmall text-ui-fg-muted">{row.original.type ?? "—"}</div>
        </div>
      ),
    }),
    col.accessor("contactPerson", { header: "Contact", cell: ({ row }) => row.original.contactPerson ?? "—" }),
    col.accessor("phone", { header: "Phone", cell: ({ row }) => <span className="txt-numeric whitespace-nowrap">{formatMobile(row.original.phone) || "—"}</span> }),
    col.accessor("gstin", { header: "GSTIN", cell: ({ row }) => (row.original.gstin ? <span className="font-mono">{row.original.gstin}</span> : "—") }),
    col.accessor("paymentTermsDays", { header: "Terms", cell: ({ row }) => paymentTermsLabel(row.original.paymentTermsDays) }),
    col.accessor("openPos", { header: "Open POs" }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) =>
        canCreatePo && row.original.isActive ? (
          <Button
            variant="transparent"
            size="icon-small"
            aria-label={`Create purchase order for ${row.original.name}`}
            nativeButton={false}
            render={<Link href={`/inventory/purchase-orders/new?supplier=${row.original.id}`} />}
          >
            <FilePlus2 />
          </Button>
        ) : null,
    }),
  ];
}

export function SuppliersTable({ rows, filtered, canCreate, createAction }: { rows: SupplierRow[]; filtered: boolean; canCreate: boolean; createAction?: React.ReactNode }) {
  const router = useRouter();
  const columns = useMemo(() => buildColumns(canCreate), [canCreate]);
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/inventory/suppliers/${r.id}`)}
      caption="Suppliers"
      meta={{ name: { sortKey: "name" }, openPos: { align: "right" }, actions: { align: "right", className: "w-12" } }}
      empty={
        filtered ? (
          <EmptyState icon={Truck} title="No suppliers match" description="Try a name, contact person, phone or GSTIN." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={Truck} title="No suppliers yet" description={canCreate ? "Add the distributors you buy parts from." : "Suppliers appear here once the store adds them."} action={canCreate ? createAction : undefined} />
        )
      }
    />
  );
}
