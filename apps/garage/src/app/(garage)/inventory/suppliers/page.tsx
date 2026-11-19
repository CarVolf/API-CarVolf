import type { Metadata } from "next";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { TabsRow } from "@/components/layout/tabs-row";
import { Card } from "@/components/ui/card";
import { listSuppliers, SUPPLIER_SORT } from "@/features/inventory/suppliers/queries";
import { AddSupplierButton } from "@/features/inventory/suppliers/supplier-actions";
import { SuppliersTable } from "@/features/inventory/suppliers/suppliers-table";
import { can } from "@/lib/access";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { InventoryTabs } from "@/features/inventory/inventory-tabs";

export const metadata: Metadata = { title: "Suppliers" };

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export default async function SuppliersPage({ searchParams }: PageProps<"/inventory/suppliers">) {
  const ctx = await requireModule("inventory");
  const sp = await searchParams;
  const params = parseListParams(sp, SUPPLIER_SORT);
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const { rows, total } = await listSuppliers(params, { status });
  const canCreate = can(ctx.access, "inventory", "create");

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Distributors and vendors you raise purchase orders with."
      />
      <TabsRow
        actions={
          <>
            <ExportCsvButton href="/inventory/suppliers/export" params={sp} access={ctx.access} module="inventory" />
            {canCreate && <AddSupplierButton canEditBank={can(ctx.access, "inventory", "settings")} />}
          </>
        }
      >
        <InventoryTabs className="mb-0" />
      </TabsRow>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Name, contact, phone or GSTIN">
          <UrlSelectFilter param="status" label="Status" options={STATUS_OPTIONS} />
        </TableToolbar>
        <SuppliersTable rows={rows} filtered={Boolean(params.q || status)} canCreate={canCreate} createAction={<AddSupplierButton canEditBank={can(ctx.access, "inventory", "settings")} variant="secondary" />} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
