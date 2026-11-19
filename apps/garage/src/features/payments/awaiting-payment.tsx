import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { StatCard } from "@/components/layout/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { billState } from "@/config/status";
import { can } from "@/lib/access";
import { formatDateTime, formatINR, formatNumber } from "@/lib/format";
import type { GarageContext } from "@/server/auth/session";
import { listAwaitingPayment, type AwaitingPaymentRow } from "./queries";

function billOf(inv: AwaitingPaymentRow["invoice"]) {
  if (!inv || inv.status === "draft") return billState.not_issued;
  return inv.amountPaid > 0 ? billState.partial : billState.unpaid;
}

/**
 * Completed vehicles held until their bill is cleared (issued and paid in full, or Pay Later).
 * Once it is, the vehicle leaves this list and appears in Vehicle Delivery.
 */
export async function AwaitingPayment({ ctx }: { ctx: GarageContext }) {
  const rows = await listAwaitingPayment();
  const due = rows.reduce((sum, r) => sum + (r.invoice ? r.invoice.total - r.invoice.amountPaid : 0), 0);
  const notIssued = rows.filter((r) => !r.invoice || r.invoice.status === "draft").length;
  const canOpenInvoice = can(ctx.access, "invoices", "view");

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Vehicles Held" value={formatNumber(rows.length)} hint="Completed, waiting for payment" />
        <StatCard label="Amount Due" value={formatINR(due / 100)} hint="On these vehicles, incl. GST" />
        <StatCard label="Invoices Not Issued" value={formatNumber(notIssued)} hint="Issue them to take payment" />
      </div>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-3">
          <CardTitle>Awaiting Payment</CardTitle>
          <p className="txt-compact-small text-ui-fg-subtle">A vehicle moves to Vehicle Delivery once its invoice is paid in full or allowed Pay Later.</p>
        </CardHeader>
        {rows.length === 0 ? (
          <EmptyState icon={CircleCheck} title="No vehicles waiting for payment" description="Completed Service Orders appear here until their bill is paid." />
        ) : (
          <Table label="Vehicles awaiting payment">
            <TableHeader>
              <TableRow>
                <TableHead>Job ID</TableHead>
                <TableHead>Customer & Vehicle</TableHead>
                <TableHead>Service Order</TableHead>
                <TableHead>Completed</TableHead>
                <TableHead>Bill</TableHead>
                <TableHead className="text-right">Balance</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Action</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const tag = billOf(r.invoice);
                const issued = r.invoice?.status === "issued";
                return (
                  <TableRow key={r.jobId}>
                    <TableCell className="font-mono whitespace-nowrap">{r.jobNumber}</TableCell>
                    <TableCell>
                      {r.customerName}
                      <div className="txt-compact-xsmall text-ui-fg-muted">
                        {r.vehicle} · <span className="font-mono">{r.registrationNo}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono whitespace-nowrap">{r.woNumber ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.completedAt ? formatDateTime(r.completedAt) : "—"}</TableCell>
                    <TableCell>
                      <Badge color={tag.color}>{tag.label}</Badge>
                    </TableCell>
                    <TableCell className="text-right txt-numeric">{r.invoice ? formatINR((r.invoice.total - r.invoice.amountPaid) / 100) : "—"}</TableCell>
                    <TableCell className="text-right">
                      {r.invoice && canOpenInvoice ? (
                        <Button size="small" variant="secondary" nativeButton={false} render={<Link href={`/invoices/${r.invoice.id}`} />}>
                          {issued ? "Record Payment" : "Issue Invoice"}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}

