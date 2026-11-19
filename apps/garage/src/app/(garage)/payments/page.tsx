import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { CircleCheck, ReceiptText } from "lucide-react";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { QueryTabs } from "@/components/layout/query-tabs";
import { BarList } from "@/components/ui/bar-list";
import { TrendChart } from "@/components/ui/trend-chart";
import { OutstandingTable } from "@/features/payments/outstanding-table";
import { PeriodSelect } from "@/features/payments/period-select";
import { AGE_BUCKET_LABELS, AGE_BUCKETS, monthLabel, PERIOD_LABELS, PERIODS, type Period } from "@/features/payments/periods";
import { collectionsOverview, listAwaitingPayment, listOutstanding, OUTSTANDING_SORT, type AwaitingPaymentRow } from "@/features/payments/queries";
import { billState } from "@/config/status";
import { REMIND_NOTE_ID } from "@/features/payments/schemas";
import { PAYMENT_METHODS } from "@/features/payments/service";
import { can } from "@/lib/access";
import { formatDateTime, formatINR, formatNumber } from "@/lib/format";
import { parseListParams } from "@/lib/list-params";
import { requireModule, type GarageContext } from "@/server/auth/session";
import { SectionTabs } from "@/components/layout/section-tabs";
import { TabsRow } from "@/components/layout/tabs-row";

export const metadata: Metadata = { title: "Payments & Outstanding" };

const TABS = [
  { value: "awaiting", label: "Awaiting Payment" },
  { value: "collections", label: "Collections" },
  { value: "outstanding", label: "Outstanding" },
];
const AGE_OPTIONS = AGE_BUCKETS.map((b) => ({ value: b, label: AGE_BUCKET_LABELS[b] }));

type SP = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SP> };

const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n === 1 ? "" : "s"}`;

export default async function PaymentsPage({ searchParams }: Props) {
  const ctx = await requireModule("payments");
  const sp = await searchParams;
  await connection(); // today, this month and ageing depend on the date
  const tab = sp.tab === "outstanding" || sp.tab === "collections" ? sp.tab : "awaiting";

  return (
    <>
      <PageHeader
        title="Payments & Outstanding"
        description={`Vehicles waiting for payment, money received and dues at ${ctx.branch.name}.`}
      />
      <TabsRow actions={tab === "outstanding" ? <ExportCsvButton href="/payments/export" access={ctx.access} module="payments" /> : undefined}>
        <SectionTabs entry="billing" access={ctx.access} label="Payments & Invoices" className="mb-0" />
      </TabsRow>
      <QueryTabs param="tab" label="Payments view" tabs={TABS} value={tab} />
      {tab === "awaiting" ? <AwaitingPayment ctx={ctx} /> : tab === "collections" ? <Collections sp={sp} /> : <Outstanding sp={sp} ctx={ctx} />}
    </>
  );
}

function billOf(inv: AwaitingPaymentRow["invoice"]) {
  if (!inv || inv.status === "draft") return billState.not_issued;
  return inv.amountPaid > 0 ? billState.partial : billState.unpaid;
}

/**
 * Completed vehicles held until their bill is cleared (issued and paid in full, or Pay Later).
 * Once it is, the vehicle leaves this list and appears in Vehicle Delivery.
 */
async function AwaitingPayment({ ctx }: { ctx: GarageContext }) {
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

async function Collections({ sp }: { sp: SP }) {
  const period: Period = (PERIODS as readonly string[]).includes(String(sp.period)) ? (sp.period as Period) : "month";
  const o = await collectionsOverview(period);
  const label = PERIOD_LABELS[period];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="txt-compact-small text-ui-fg-subtle">Showing {label.toLowerCase()} for this branch.</p>
        <PeriodSelect value={period} />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Collected" value={formatINR(o.collected.value / 100)} hint={`${label} · ${plural(o.collected.n, "receipt")}`} />
        <StatCard label="Today" value={formatINR(o.today.value / 100)} hint={plural(o.today.n, "receipt")} />
        <StatCard
          label="Collection Rate"
          value={o.rate == null ? "—" : `${o.rate}%`}
          hint={o.rate == null ? `No invoices issued ${label.toLowerCase()}` : `Paid share of ${formatINR(o.issuedValue / 100)} issued ${label.toLowerCase()}`}
        />
        <StatCard label="Pending Dues" value={formatINR(o.pending.value / 100)} hint={plural(o.pending.n, "invoice")} />
      </div>
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Collected by Month</CardTitle>
          </CardHeader>
          <CardContent>
            {o.trend.every((t) => t.value === 0) ? (
              <p className="txt-compact-small text-ui-fg-muted">No payments in the last six months.</p>
            ) : (
              <TrendChart
                label="Collected in each of the last six months"
                valueLabel="Collected"
                height="h-60"
                data={o.trend.map((t) => ({ key: t.month, short: monthLabel(t.month).slice(0, 3), long: monthLabel(t.month), value: t.value / 100 }))}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>By Method</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              format={(p) => formatINR(p / 100)}
              label={`Collected by payment method, ${label.toLowerCase()}`}
              items={o.methods.map((m) => ({ key: m.method, label: PAYMENT_METHODS[m.method], value: m.value, hint: plural(m.n, "receipt") }))}
              empty={`No payments ${label.toLowerCase()}.`}
            />
          </CardContent>
        </Card>
      </div>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-3">
          <CardTitle>Recent Transactions</CardTitle>
        </CardHeader>
        {o.recent.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No payments yet" description="Payments recorded against invoices appear here with their receipt numbers." />
        ) : (
          <Table label="Recent transactions">
            <TableHeader>
              <TableRow>
                <TableHead>Receipt</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Invoices</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Received</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.recent.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/payments/receipts/${p.id}`} className="font-mono whitespace-nowrap text-ui-fg-interactive hover:underline">
                      {p.receiptNumber}
                    </Link>
                  </TableCell>
                  <TableCell>{p.customerName}</TableCell>
                  <TableCell className="font-mono txt-compact-small">{p.invoices.join(", ")}</TableCell>
                  <TableCell>
                    {PAYMENT_METHODS[p.method]}
                    {p.reference && <div className="txt-compact-xsmall text-ui-fg-muted">{p.reference}</div>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(p.receivedAt)}</TableCell>
                  <TableCell className="text-right txt-numeric">{formatINR(p.amount / 100)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}

async function Outstanding({ sp, ctx }: { sp: SP; ctx: GarageContext }) {
  const params = parseListParams(sp, OUTSTANDING_SORT);
  const age = typeof sp.age === "string" ? sp.age : undefined;
  const { rows, total, ageing, payables } = await listOutstanding(params, { age });

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {ageing.map((a) => (
          <StatCard key={a.bucket} label={AGE_BUCKET_LABELS[a.bucket]} value={formatINR(a.value / 100)} hint={`${plural(a.n, "invoice")}${a.bucket === "0-30" ? ", incl. not yet due" : " past due"}`} />
        ))}
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Invoice no., customer, mobile or registration">
          <UrlSelectFilter param="age" label="Ageing" options={AGE_OPTIONS} />
        </TableToolbar>
        <OutstandingTable
          rows={rows}
          payables={payables}
          filtered={Boolean(params.q || age)}
          canCollect={can(ctx.access, "payments", "create")}
          canPayLater={can(ctx.access, "payments", "edit")}
        />
        <Pagination total={total} page={params.page} size={params.size} />
        <p id={REMIND_NOTE_ID} className="hairline-t border-ui-border-base px-4 py-3 txt-compact-xsmall text-ui-fg-muted">
          WhatsApp reminders arrive in a later release. Ageing counts days past each invoice&apos;s due date.
        </p>
      </Card>
    </>
  );
}
