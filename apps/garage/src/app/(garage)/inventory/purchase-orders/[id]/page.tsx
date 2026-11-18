import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DetailList } from "@/components/layout/detail-list";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PurchaseOrderActions } from "@/features/inventory/purchase-orders/po-actions";
import { getPurchaseOrder } from "@/features/inventory/purchase-orders/queries";
import { isInterState, lineGross, poTotals, remainingQty } from "@/features/inventory/purchase-orders/schemas";
import { PoStatusBadge } from "@/features/inventory/purchase-orders/status-badge";
import { paymentTermsLabel } from "@/features/inventory/suppliers/schemas";
import { formatRateBp } from "@/features/settings/settings-schemas";
import { can } from "@/lib/access";
import { formatDate, formatINR, formatRelativeDate } from "@/lib/format";
import { formatQty, toMilli } from "@/lib/quantity";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Purchase Order" };

export default async function PurchaseOrderPage({ params }: PageProps<"/inventory/purchase-orders/[id]">) {
  const ctx = await requireModule("inventory");
  const { id } = await params;
  await connection(); // timeline shows relative times
  const data = await getPurchaseOrder(id);
  if (!data) notFound();
  const { po, supplier, branch, lines } = data;
  const interState = isInterState(supplier.gstin, branch.gstin);
  const totals = poTotals(
    lines.map((l) => ({ quantity: l.quantityOrdered, unitCost: l.unitCost, taxRate: l.taxRate })),
    interState,
  );
  const anyReceived = lines.some((l) => toMilli(l.quantityReceived) > 0);
  const unpriced = lines.filter((l) => l.unitCost == null).length;

  return (
    <>
      <PageHeader
        title={po.number}
        description={`${supplier.name} · deliver to ${branch.name}`}
        actions={
          <PurchaseOrderActions
            poId={po.id}
            number={po.number}
            status={po.status}
            anyReceived={anyReceived}
            lines={lines.map((l) => ({
              id: l.id,
              partNumber: l.partNumber,
              partName: l.partName,
              unit: l.unit,
              remaining: remainingQty(l),
              unitCost: l.unitCost,
            }))}
            can={{ edit: can(ctx.access, "inventory", "edit"), cancel: can(ctx.access, "inventory", "delete") }}
          />
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-0 py-0">
            <CardHeader className="py-4">
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <Table label="Order items">
              <TableHeader>
                <TableRow className="hairline-t">
                  <TableHead>Part</TableHead>
                  <TableHead className="text-right">Ordered</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead className="text-right">Unit Cost</TableHead>
                  <TableHead className="text-right">GST</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <div className="txt-compact-small-plus">{l.partName}</div>
                      <div className="font-mono txt-compact-xsmall whitespace-nowrap text-ui-fg-muted">{l.partNumber}</div>
                    </TableCell>
                    <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(l.quantityOrdered, l.unit)}</TableCell>
                    <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(l.quantityReceived)}</TableCell>
                    <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(remainingQty(l))}</TableCell>
                    <TableCell className="text-right txt-numeric whitespace-nowrap">
                      {l.unitCost != null ? formatINR(l.unitCost / 100) : <span className="text-ui-fg-muted">Not priced</span>}
                    </TableCell>
                    <TableCell className="text-right txt-numeric">{formatRateBp(l.taxRate)}</TableCell>
                    <TableCell className="text-right txt-numeric whitespace-nowrap">
                      {l.unitCost != null ? formatINR(lineGross(l.quantityOrdered, l.unitCost) / 100) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex justify-end hairline-t border-ui-border-base p-4">
              <dl className="flex w-full max-w-xs flex-col gap-2 txt-compact-small">
                <div className="flex justify-between">
                  <dt className="text-ui-fg-subtle">Subtotal</dt>
                  <dd className="txt-numeric">{formatINR(totals.taxableAmount / 100)}</dd>
                </div>
                {interState ? (
                  <div className="flex justify-between">
                    <dt className="text-ui-fg-subtle">IGST</dt>
                    <dd className="txt-numeric">{formatINR(totals.igst / 100)}</dd>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <dt className="text-ui-fg-subtle">CGST</dt>
                      <dd className="txt-numeric">{formatINR(totals.cgst / 100)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-ui-fg-subtle">SGST</dt>
                      <dd className="txt-numeric">{formatINR(totals.sgst / 100)}</dd>
                    </div>
                  </>
                )}
                {totals.roundOff !== 0 && (
                  <div className="flex justify-between">
                    <dt className="text-ui-fg-subtle">Round Off</dt>
                    <dd className="txt-numeric">{formatINR(totals.roundOff / 100)}</dd>
                  </div>
                )}
                <div className="flex justify-between hairline-t border-ui-border-base pt-2 txt-compact-medium-plus">
                  <dt>Total</dt>
                  <dd className="txt-numeric">{formatINR(totals.total / 100)}</dd>
                </div>
                {unpriced > 0 && (
                  <p className="txt-compact-xsmall text-ui-fg-muted">
                    {unpriced} item{unpriced === 1 ? "" : "s"} not priced yet; counted as ₹0.
                  </p>
                )}
              </dl>
            </div>
          </Card>
          {po.notes && (
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="txt-small whitespace-pre-line text-ui-fg-subtle">{po.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <DetailList
                columns={1}
                items={[
                  ["Status", <PoStatusBadge key="s" status={po.status} />],
                  [
                    "Supplier",
                    <Link key="sup" href={`/inventory/suppliers/${supplier.id}`} className="text-ui-fg-interactive hover:underline">
                      {supplier.name}
                    </Link>,
                  ],
                  ["Deliver To", branch.name],
                  ["Date", formatDate(po.createdAt)],
                  ["Expected", po.expectedDate ? formatDate(po.expectedDate) : null],
                  ["Payment Terms", paymentTermsLabel(po.paymentTermsDays)],
                  ["Placed", po.approvedAt ? formatDate(po.approvedAt) : null],
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {data.activity.length === 0 ? (
                <p className="txt-compact-small text-ui-fg-muted">Nothing yet.</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {data.activity.map((a) => (
                    <li key={a.id} className="txt-compact-small">
                      <p className="text-ui-fg-base">{a.summary}</p>
                      <p className="txt-compact-xsmall text-ui-fg-muted">
                        {a.actor} · {formatRelativeDate(a.at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
