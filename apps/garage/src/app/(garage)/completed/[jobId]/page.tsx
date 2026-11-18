import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { estimateStatus, inspectionStatus, invoiceStatus, workOrderStatus } from "@/config/status";
import { LatePaymentButton } from "@/features/completed/late-payment-button";
import { getCompletedJob, type CompletedJobDetail } from "@/features/completed/queries";
import { isOverdue } from "@/features/invoices/billing";
import { JobStrip } from "@/features/jobs/job-strip";
import { JobTimeline } from "@/features/jobs/job-timeline";
import { PAYMENT_METHOD_OPTIONS } from "@/features/payments/schemas";
import { can } from "@/lib/access";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";
import { formatQty } from "@/lib/quantity";
import { requireModule } from "@/server/auth/session";

export const metadata: Metadata = { title: "Completed Service" };

const money = (paise: number) => formatINR(paise / 100);

type Line = CompletedJobDetail["lines"][number];
type Doc = { key: string; kind: string; number: string; meta: React.ReactNode; view: string | null; print: string | null };

function LineTable({ lines, empty, parts }: { lines: Line[]; empty: string; parts?: boolean }) {
  if (lines.length === 0) return <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">{empty}</p>;
  return (
    <Table label={parts ? "Parts" : "Services and labour"}>
      <TableHeader>
        <TableRow className="hairline-t">
          <TableHead>{parts ? "Part" : "Service"}</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="text-right">Rate</TableHead>
          <TableHead className="text-right">Amount</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.map((l) => (
          <TableRow key={l.id}>
            <TableCell>
              <div className="txt-compact-small-plus">{l.description}</div>
              {l.partNumber && <div className="font-mono txt-compact-xsmall whitespace-nowrap text-ui-fg-muted">{l.partNumber}</div>}
            </TableCell>
            <TableCell className="text-right txt-numeric whitespace-nowrap">{formatQty(l.quantity, l.unit)}</TableCell>
            <TableCell className="text-right txt-numeric whitespace-nowrap">{money(l.unitPrice)}</TableCell>
            <TableCell className="text-right txt-numeric whitespace-nowrap">{money(l.total)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default async function CompletedJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const ctx = await requireModule("completed");
  const { jobId } = await params;
  await connection(); // overdue is relative to today
  const data = await getCompletedJob(ctx.garage.id, ctx.branches.map((b) => b.id), jobId);
  if (!data) notFound();
  const { job, totals } = data;
  const a = ctx.access;

  const docs: Doc[] = [
    ...data.inspections.map((i) => ({
      key: i.id,
      kind: "Inspection",
      number: i.number,
      meta: <Badge color={inspectionStatus[i.status].color}>{inspectionStatus[i.status].label}</Badge>,
      view: can(a, "inspections") ? `/inspections/${i.id}` : null,
      print: can(a, "inspections") ? `/inspections/${i.id}/print` : null,
    })),
    ...data.estimates.map((e) => ({
      key: e.id,
      kind: e.version > 1 ? `Estimate (v${e.version})` : "Estimate",
      number: e.number,
      meta: (
        <span className="flex items-center gap-2">
          <Badge color={estimateStatus[e.status].color}>{estimateStatus[e.status].label}</Badge>
          <span className="txt-numeric">{money(e.total)}</span>
        </span>
      ),
      view: can(a, "estimates") ? `/estimates/${e.id}` : null,
      print: can(a, "estimates") ? `/estimates/${e.id}/print` : null,
    })),
    ...data.sheets.map((s) => ({
      key: s.id,
      kind: "Job Sheet",
      number: s.number,
      meta: <Badge color={workOrderStatus[s.status].color}>{workOrderStatus[s.status].label}</Badge>,
      view: can(a, "job_sheets") ? `/job-sheets/${s.id}` : null,
      print: can(a, "job_sheets") ? `/job-sheets/${s.id}/print` : null,
    })),
    ...data.invoices.map((i) => {
      const tag = i.status === "void" ? null : invoiceStatus[isOverdue(i) ? "overdue" : i.paymentStatus];
      return {
        key: i.id,
        kind: i.kind === "payment_memo" ? "Payment Memo" : "Tax Invoice",
        number: i.number ?? "—",
        meta: (
          <span className="flex items-center gap-2">
            {tag ? <Badge color={tag.color}>{tag.label}</Badge> : <span className="text-ui-fg-muted">Void</span>}
            <span className="txt-numeric">{money(i.total)}</span>
          </span>
        ),
        view: can(a, "invoices") ? `/invoices/${i.id}` : null,
        print: can(a, "invoices") ? `/invoices/${i.id}/print` : null,
      };
    }),
    ...(data.delivery?.gatePass
      ? [
          {
            key: "gate-pass",
            kind: "Gate Pass",
            number: data.delivery.gatePass,
            meta: data.delivery.deliveredAt ? <span>Delivered {formatDateTime(data.delivery.deliveredAt)}</span> : null,
            view: null,
            print: can(a, "delivery") ? `/delivery/${job.id}/gate-pass` : null,
          },
        ]
      : []),
  ];

  const parts = data.lines.filter((l) => l.kind === "part");
  const services = data.lines.filter((l) => l.kind !== "part");
  const canPay = can(a, "payments", "create") && totals.balance > 0 && data.payable.length > 0;
  const canCheckIn = can(a, "check_in", "create");
  const methodLabel = (m: string) => PAYMENT_METHOD_OPTIONS.find((o) => o.value === m)?.label ?? m;

  return (
    <>
      <PageHeader
        title={job.jobNumber}
        description={`Delivered${data.delivery?.deliveredAt ? ` ${formatDate(data.delivery.deliveredAt)}` : ""} · ${job.customer.name}`}
        actions={
          <>
            <Button variant="secondary" nativeButton={false} render={<Link href="/completed" />}>
              <ArrowLeft />
              Completed Services
            </Button>
            {canCheckIn && (
              <Button variant="secondary" nativeButton={false} render={<Link href={`/check-in?vehicle=${job.vehicle.id}`} />}>
                <RotateCcw />
                Check In Again
              </Button>
            )}
            {canPay && <LatePaymentButton customerId={job.customer.id} customerName={job.customer.name} invoices={data.payable} canPayLater={can(a, "payments", "edit")} />}
          </>
        }
      />

      <div className="mb-4">
        <JobStrip job={job} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Services and Labour</CardTitle>
            </CardHeader>
            <LineTable lines={services} empty="No services on the job sheet." />
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Parts</CardTitle>
            </CardHeader>
            <LineTable lines={parts} parts empty="No parts used." />
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Documents</CardTitle>
            </CardHeader>
            {docs.length === 0 ? (
              <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">No documents on this visit.</p>
            ) : (
              <ul>
                {docs.map((d) => (
                  <li key={d.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 hairline-t border-ui-border-base px-4 py-3">
                    <div className="min-w-40 flex-1">
                      <p className="txt-compact-xsmall text-ui-fg-muted">{d.kind}</p>
                      {d.view ? (
                        <Link href={d.view} className="font-mono txt-compact-small-plus hover:underline">
                          {d.number}
                        </Link>
                      ) : (
                        <p className="font-mono txt-compact-small-plus">{d.number}</p>
                      )}
                    </div>
                    <div className="txt-compact-small">{d.meta}</div>
                    {d.print && (
                      <Button variant="transparent" size="small" nativeButton={false} render={<Link href={d.print} />}>
                        Print
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Payments Received</CardTitle>
            </CardHeader>
            {data.payments.length === 0 ? (
              <p className="px-4 pb-4 txt-compact-small text-ui-fg-muted">No payments recorded against this job&apos;s invoices.</p>
            ) : (
              <Table label="Payments received">
                <TableHeader>
                  <TableRow className="hairline-t">
                    <TableHead>Receipt</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Invoice</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono whitespace-nowrap">
                        {p.receiptNumber}
                        {p.status !== "received" && <span className="ml-2 font-sans txt-compact-xsmall text-ui-fg-error">{p.status === "bounced" ? "Bounced" : "Refunded"}</span>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{formatDate(p.receivedAt)}</TableCell>
                      <TableCell>
                        {methodLabel(p.method)}
                        {p.reference && <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{p.reference}</div>}
                      </TableCell>
                      <TableCell className="font-mono whitespace-nowrap">{p.invoiceNumber ?? "—"}</TableCell>
                      <TableCell className="text-right txt-numeric whitespace-nowrap">{money(p.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Bill</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 txt-compact-small">
                <dt className="text-ui-fg-subtle">Invoiced</dt>
                <dd className="text-right txt-numeric">{money(totals.total)}</dd>
                <dt className="text-ui-fg-subtle">Paid</dt>
                <dd className="text-right txt-numeric">{money(totals.paid)}</dd>
                <dt className="hairline-t border-ui-border-base pt-2 txt-compact-small-plus text-ui-fg-base">Balance Due</dt>
                <dd className="hairline-t border-ui-border-base pt-2 text-right txt-compact-small-plus txt-numeric">{money(totals.balance)}</dd>
              </dl>
              {data.invoices.every((i) => i.status !== "issued") && <p className="mt-3 txt-compact-small text-ui-fg-muted">No invoice was issued for this visit.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <JobTimeline events={data.timeline} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
