"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Download, MoreHorizontal, Package, Plus, SlidersHorizontal } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@bms-carvolf/ui/dropdown-menu";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { EmptyState } from "@/components/layout/empty-state";
import { stockStatus } from "@/config/status";
import { formatINR } from "@bms-carvolf/utils/format";
import { formatQty } from "@/lib/quantity";
import { loadPartForEdit } from "./actions";
import { AdjustStockDialog } from "./adjust-stock-dialog";
import { ImportFromMasterDialog } from "./import-dialog";
import { PartForm } from "./part-form";
import type { AdjustablePart, PartFormOptions, PartRow } from "./queries";
import type { PartInput } from "./schemas";
import { fitsLabel, stockStatusOf } from "./stock-helpers";
import { Presence } from "@bms-carvolf/ui/presence";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

type Rights = { create: boolean; edit: boolean; export: boolean };
type Shared = { options: PartFormOptions; parts: AdjustablePart[]; branchName: string; can: Rights };

const col = columnHelper<PartRow>();

/** Header buttons: Export, Adjust Stock, Add Part (each only with its right). */
export function PartsHeaderActions({ options, parts, branchName, can }: Shared) {
  const params = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  return (
    <>
      {can.export && <ExportCsvButton href="/inventory/parts/export" params={params} />}
      {can.edit && (
        <Button variant="outline" onClick={() => setAdjustOpen(true)}>
          <SlidersHorizontal />
          Adjust Stock
        </Button>
      )}
      {can.create && (
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Download />
          Import from CarVolf
        </Button>
      )}
      {can.create && (
        <Button onClick={() => setAddOpen(true)}>
          <Plus />
          Add Part
        </Button>
      )}
      <Presence open={addOpen}>{(o) => <PartForm open={o} onOpenChange={setAddOpen} options={options} branchName={branchName} />}</Presence>
      <Presence open={importOpen}>{(o) => <ImportFromMasterDialog open={o} onOpenChange={setImportOpen} branchName={branchName} />}</Presence>
      <Presence open={adjustOpen}>{(o) => <AdjustStockDialog open={o} onOpenChange={setAdjustOpen} parts={parts} branchName={branchName} />}</Presence>
    </>
  );
}

export function PartsTable({ rows, filtered, options, parts, branchName, can }: Shared & { rows: PartRow[]; filtered: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ id: string; defaults: PartInput } | null>(null);
  const [adjusting, setAdjusting] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [, startTransition] = useTransition();

  const columns = useMemo<Columns<PartRow>>(() => {
    function openEdit(id: string) {
      startTransition(async () => {
        const r = await loadPartForEdit(id);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        setEditing({ id, defaults: r.data });
      });
    }
    return [
      col.accessor("name", {
        header: "Part",
        cell: ({ row }) => (
          <div className="min-w-48">
            <Link href={`/inventory/parts/${row.original.id}`} className="text-sm font-medium text-foreground hover:underline">
              {row.original.name}
            </Link>
            <div className="text-xs text-muted-foreground">{fitsLabel(row.original.isUniversal, row.original.models)}</div>
          </div>
        ),
      }),
      col.accessor("category", { header: "Category", cell: ({ row }) => row.original.category ?? "—" }),
      col.accessor("brand", { header: "Brand", cell: ({ row }) => row.original.brand ?? "—" }),
      col.accessor("partNumber", { header: "Part No.", cell: ({ row }) => <span className="font-mono text-sm">{row.original.partNumber}</span> }),
      col.accessor("sellingPrice", { header: "Price", cell: ({ row }) => formatINR(row.original.sellingPrice / 100) }),
      col.accessor("available", { header: "Available", cell: ({ row }) => formatQty(row.original.available, row.original.unit) }),
      col.display({
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const s = stockStatus[stockStatusOf(row.original.available, row.original.reorderLevel)];
          return <StatusBadge tone={s.color}>{s.label}</StatusBadge>;
        },
      }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {can.edit && <DropdownMenuItem onClick={() => openEdit(row.original.id)}>Edit</DropdownMenuItem>}
                {can.edit && <DropdownMenuItem onClick={() => setAdjusting(row.original.id)}>Adjust Stock</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => router.push(`/inventory/parts/${row.original.id}#stock-card`)}>Stock Card</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      }),
    ];
  }, [can.edit, router]);

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/inventory/parts/${r.id}`)}
        caption="Parts"
        meta={{
          name: { sortKey: "name" },
          partNumber: { sortKey: "number", className: "whitespace-nowrap" },
          sellingPrice: { align: "right", sortKey: "price", className: "whitespace-nowrap" },
          available: { align: "right", sortKey: "available", className: "whitespace-nowrap" },
          actions: { className: "w-12" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Package} title="No parts match these filters" description="Try another name, part number or brand, or clear a filter." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState
              icon={Package}
              title="No parts yet"
              description={can.create ? "Add your first part with its opening stock." : "Parts appear here once the store keeper adds them."}
              action={
                can.create ? (
                  <Button variant="outline" onClick={() => setAdding(true)}>
                    <Plus />
                    Add Part
                  </Button>
                ) : undefined
              }
            />
          )
        }
      />
      <Presence open={adding}>{(o) => <PartForm open={o} onOpenChange={setAdding} options={options} branchName={branchName} />}</Presence>
      <PresenceFor value={editing}>
        {(row, o) => (
          <PartForm
            open={o}
            onOpenChange={(next) => !next && setEditing(null)}
            options={options}
            partId={row.id}
            defaults={row.defaults}
            branchName={branchName}
          />
        )}
      </PresenceFor>
      <PresenceFor value={adjusting}>
        {(id, o) => <AdjustStockDialog open={o} onOpenChange={(next) => !next && setAdjusting(null)} parts={parts} partId={id} branchName={branchName} />}
      </PresenceFor>
    </>
  );
}
