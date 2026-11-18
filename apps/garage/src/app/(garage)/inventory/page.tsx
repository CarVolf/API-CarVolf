import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { History, PackageCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { stockStatus } from "@/config/status";
import { inventoryOverview } from "@/features/inventory/overview/queries";
import { STOCK_REASON_LABELS } from "@/features/inventory/parts/schemas";
import { formatAgo, formatDateTime, signedQty, stockStatusOf } from "@/features/inventory/parts/stock-helpers";
import { can } from "@/lib/access";
import { formatINR } from "@/lib/format";
import { formatQty, toMilli } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import { requireModule } from "@/server/auth/session";
import { InventoryTabs } from "@/features/inventory/inventory-tabs";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryOverviewPage() {
  const ctx = await requireModule("inventory");
  await connection(); // "12 min ago" is per request
  const now = new Date();
  const data = await inventoryOverview();
  const canReorder = can(ctx.access, "inventory", "create");

  return (
    <>
      <PageHeader title="Inventory" description={`Stock, value and purchase orders for ${data.branchName}.`} />
      <InventoryTabs />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total SKUs" value={data.stats.skus} />
        <StatCard label="Stock Value" value={formatINR(data.stats.stockValue / 100)} hint="On hand × purchase price" />
        <StatCard label="Low Stock" value={data.stats.lowStock} hint="At or below reorder level" />
        <StatCard label="Open POs" value={data.stats.openPos} hint="Draft, pending or part received" />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Low Stock</CardTitle>
            <CardDescription>Emptiest first.</CardDescription>
            {data.stats.lowStock > data.lowStock.length && (
              <CardAction>
                <Link href="/inventory/parts?stock=low_stock" className="txt-compact-small-plus text-ui-fg-interactive hover:underline">
                  View All
                </Link>
              </CardAction>
            )}
          </CardHeader>
          {data.lowStock.length === 0 ? (
            <EmptyState icon={PackageCheck} title="Nothing below reorder level" description="Parts show here when available stock drops to their reorder level." />
          ) : (
            <Table label="Low stock">
              <TableHeader>
                <TableRow className="hairline-t">
                  <TableHead>Part</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right">Reorder At</TableHead>
                  {canReorder && (
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.lowStock.map((p) => {
                  const s = stockStatus[stockStatusOf(p.available, p.reorderLevel)];
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="min-w-44">
                        <Link href={`/inventory/parts/${p.id}`} className="txt-compact-medium-plus text-ui-fg-base hover:underline">
                          {p.name}
                        </Link>
                        <div className="flex items-center gap-2 txt-compact-xsmall text-ui-fg-muted">
                          <span className="font-mono whitespace-nowrap">{p.partNumber}</span>
                          <Badge color={s.color}>{s.label}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(p.available, p.unit)}</TableCell>
                      <TableCell className="text-right txt-numeric whitespace-nowrap text-ui-fg-subtle">
                        {p.reorderLevel ? formatQty(p.reorderLevel, p.unit) : "—"}
                      </TableCell>
                      {canReorder && (
                        <TableCell className="text-right">
                          <Link href={`/inventory/purchase-orders/new?part=${p.id}`} className="txt-compact-small-plus text-ui-fg-interactive hover:underline">
                            Reorder
                          </Link>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Recent Movements</CardTitle>
            <CardDescription>Last 10 at {data.branchName}.</CardDescription>
          </CardHeader>
          {data.recent.length === 0 ? (
            <EmptyState icon={History} title="No stock movements yet" description="Opening stock, receipts and adjustments appear here." />
          ) : (
            <Table label="Recent stock movements">
              <TableHeader>
                <TableRow className="hairline-t">
                  <TableHead>When</TableHead>
                  <TableHead>Part</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.recent.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="whitespace-nowrap text-ui-fg-subtle">
                      <time dateTime={new Date(m.createdAt).toISOString()} title={formatDateTime(m.createdAt)}>
                        {formatAgo(m.createdAt, now)}
                      </time>
                    </TableCell>
                    <TableCell className="min-w-40">
                      <Link href={`/inventory/parts/${m.partId}`} className="text-ui-fg-base hover:underline">
                        {m.partName}
                      </Link>
                    </TableCell>
                    <TableCell className={cn("text-right txt-numeric whitespace-nowrap", toMilli(m.quantity) < 0 ? "text-ui-fg-error" : "text-ui-fg-base")}>
                      {signedQty(m.quantity)} {m.unit}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{STOCK_REASON_LABELS[m.reason]}</TableCell>
                    <TableCell className="max-w-36 truncate whitespace-nowrap" title={m.poNumber ?? m.woNumber ?? undefined}>
                      {m.poId ? (
                        <Link href={`/inventory/purchase-orders/${m.poId}`} className="font-mono text-ui-fg-interactive hover:underline">
                          {m.poNumber}
                        </Link>
                      ) : m.woNumber ? (
                        <span className="font-mono">{m.woNumber}</span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="max-w-32 truncate whitespace-nowrap text-ui-fg-subtle" title={m.by ?? "System"}>
                      {m.by ?? "System"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
