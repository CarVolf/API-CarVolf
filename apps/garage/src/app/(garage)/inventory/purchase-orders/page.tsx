import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Button } from "@bms-carvolf/ui/button";
import { Card } from "@bms-carvolf/ui/card";
import { PurchaseOrdersTable } from "@/features/inventory/purchase-orders/po-table";
import { listPurchaseOrders, PO_SORT, purchaseOrderStats, supplierFilterOptions } from "@bms-carvolf/core/features/inventory/purchase-orders/queries";
import { PO_STATUSES } from "@bms-carvolf/core/features/inventory/purchase-orders/schemas";
import { can } from "@bms-carvolf/authorization/access";
import { formatINR } from "@bms-carvolf/utils/format";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { PURCHASE_TABS } from "@bms-carvolf/core/features/inventory/inventory-tabs";
import { purchaseOrderStatus } from "@bms-carvolf/core/config/status";

export const metadata: Metadata = { title: "Purchase Orders" };

const STATUS_OPTIONS = PO_STATUSES.map((s) => ({ value: s, label: purchaseOrderStatus[s].label }));

export default async function PurchaseOrdersPage({ searchParams }: PageProps<"/inventory/purchase-orders">) {
  const ctx = await requireModule("inventory");
  const sp = await searchParams;
  const params = parseListParams(sp, PO_SORT);
  const status = typeof sp.status === "string" ? sp.status : undefined;
  const supplier = typeof sp.supplier === "string" ? sp.supplier : undefined;
  const [{ rows, total }, stats, suppliers] = await Promise.all([listPurchaseOrders(params, { status, supplier }), purchaseOrderStats(), supplierFilterOptions()]);
  const canCreate = can(ctx.access, "inventory", "create");

  return (
    <>
      <PageHeader title="Purchase Orders" description="Orders to suppliers; receiving adds stock." />
      <PageTabs
        actions={
          <>
            <ExportCsvButton href="/inventory/purchase-orders/export" params={sp} access={ctx.access} module="inventory" />
            {canCreate && (
              <Button asChild><Link href="/inventory/purchase-orders/new"><Plus />Create PO</Link></Button>
            )}
          </>
        } tabs={PURCHASE_TABS} label="Purchase sections" />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open POs" value={stats.open} />
        <StatCard label="Awaiting Receipt" value={formatINR(stats.awaitingValue / 100)} hint="Outstanding quantity at ordered cost, incl. GST" />
        <StatCard label="Received This Month" value={stats.receivedThisMonth} />
        <StatCard label="Cancelled" value={stats.cancelled} />
      </div>
      <TabsRow
        filters={
          <TableToolbar inline placeholder="PO number, supplier or part number">
            <UrlSelectFilter param="status" label="Status" options={STATUS_OPTIONS} />
            <UrlSelectFilter param="supplier" label="Supplier" options={suppliers} />
          </TableToolbar>
        }
      />
      <Card className="gap-0 py-0">
        <PurchaseOrdersTable rows={rows} filtered={Boolean(params.q || status || supplier)} canCreate={canCreate} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
