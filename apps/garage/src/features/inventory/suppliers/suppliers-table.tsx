"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2, Truck } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { paymentTermsLabel } from "@bms-carvolf/core/features/inventory/suppliers/schemas";
import type { SupplierRow } from "@bms-carvolf/core/features/inventory/suppliers/queries";
import { activeState, markerColor } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { DeleteDialog, RowActions } from "@/features/platform/masters/ui-kit";
import { deleteSupplier } from "@bms-carvolf/core/features/inventory/suppliers/actions";

const col = columnHelper<SupplierRow>();

type RowHandlers = { onEdit?: (r: SupplierRow) => void; onDelete?: (r: SupplierRow) => void };

function buildColumns(canCreatePo: boolean, h: RowHandlers): Columns<SupplierRow> {
  return [
    col.accessor("name", {
      header: "Supplier",
      cell: ({ row }) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{row.original.name}</span>
            {row.original.isDefault && <StatusBadge tone={markerColor}>Default</StatusBadge>}
            {!row.original.isActive && <StatusBadge tone={activeState.inactive.color}>{activeState.inactive.label}</StatusBadge>}
          </div>
          <div className="text-xs text-muted-foreground">{row.original.type ?? "—"}</div>
        </div>
      ),
    }),
    col.accessor("contactPerson", { header: "Contact", cell: ({ row }) => row.original.contactPerson ?? "—" }),
    col.accessor("phone", { header: "Phone", cell: ({ row }) => <span className="tabular-nums whitespace-nowrap">{formatMobile(row.original.phone) || "—"}</span> }),
    col.accessor("gstin", { header: "GSTIN", cell: ({ row }) => (row.original.gstin ? <span className="font-mono">{row.original.gstin}</span> : "—") }),
    col.accessor("paymentTermsDays", { header: "Terms", cell: ({ row }) => paymentTermsLabel(row.original.paymentTermsDays) }),
    col.accessor("openPos", { header: "Open POs" }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-0.5">
          {canCreatePo && row.original.isActive && (
            <Button variant="ghost" size="icon-sm" aria-label={`Create purchase order for ${row.original.name}`} asChild>
              <Link href={`/inventory/purchase-orders/new?supplier=${row.original.id}`}>
                <FilePlus2 />
              </Link>
            </Button>
          )}
          <RowActions
            label={row.original.name}
            onEdit={h.onEdit ? () => h.onEdit!(row.original) : undefined}
            onDelete={h.onDelete ? () => h.onDelete!(row.original) : undefined}
          />
        </div>
      ),
    }),
  ];
}

export function SuppliersTable({
  rows,
  filtered,
  canCreate,
  canEdit = false,
  canDelete = false,
  createAction,
}: {
  rows: SupplierRow[];
  filtered: boolean;
  canCreate: boolean;
  /** Inventory Edit right: a pencil on each row opens the supplier with the edit form. */
  canEdit?: boolean;
  /** Inventory Delete right: a bin on each row; the server refuses while open POs exist. */
  canDelete?: boolean;
  createAction?: React.ReactNode;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);
  const columns = useMemo(
    () =>
      buildColumns(canCreate, {
        onEdit: canEdit ? (r) => router.push(`/inventory/suppliers/${r.id}?edit=1`) : undefined,
        onDelete: canDelete ? (r) => setDeleting({ id: r.id, label: r.name }) : undefined,
      }),
    [canCreate, canEdit, canDelete, router],
  );
  return (
    <>
    <DeleteDialog
      target={deleting}
      noun="supplier"
      description="The supplier is removed from your lists and new purchase orders. Past purchase orders and Part In entries keep its name. Suppliers with open purchase orders can't be deleted."
      onClose={() => setDeleting(null)}
      action={deleteSupplier}
    />
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/inventory/suppliers/${r.id}`)}
      caption="Suppliers"
      meta={{ name: { sortKey: "name" }, openPos: { align: "right" }, actions: { align: "right", className: "w-28" } }}
      empty={
        filtered ? (
          <EmptyState icon={Truck} title="No suppliers match" description="Try a name, contact person, phone or GSTIN." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={Truck} title="No suppliers yet" description={canCreate ? "Add the distributors you buy parts from." : "Suppliers appear here once the store adds them."} action={canCreate ? createAction : undefined} />
        )
            }
    />
    </>
  );
}
