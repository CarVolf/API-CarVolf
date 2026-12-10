import type { Metadata } from "next";
import { PageTabs } from "@/components/layout/page-tabs";
import { TabsRow } from "@/components/layout/tabs-row";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ReceiptText } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@bms-carvolf/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@bms-carvolf/ui/table";
import { BarList } from "@bms-carvolf/ui/bar-list";
import { TrendChart } from "@bms-carvolf/ui/trend-chart";
import { PeriodSelect } from "@/features/payments/period-select";
import { monthLabel, PERIOD_LABELS, PERIODS, type Period } from "@bms-carvolf/core/features/payments/periods";
import { collectionsOverview } from "@bms-carvolf/core/features/payments/queries";
import { PAYMENT_METHODS } from "@bms-carvolf/core/features/payments/service";
import { formatDateTime, formatINR, formatNumber } from "@bms-carvolf/utils/format";
import { requireModule } from "@bms-carvolf/core/server/auth/session";
import { NEW_TAB } from "@bms-carvolf/core/lib/new-tab";

export const metadata: Metadata = { title: "Payments & Outstanding" };


type SP = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SP> };

const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n === 1 ? "" : "s"}`;

export default async function PaymentsPage({ searchParams }: Props) {
  const ctx = await requireModule("payments");
  const sp = await searchParams;
  // Outstandings has its own page now; keep old ?tab=outstanding links working.
  if (sp.tab === "outstanding") {
    const rest = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (k !== "tab" && typeof v === "string") rest.set(k, v);
    redirect(`/payments/outstanding${rest.size ? `?${rest}` : ""}`);
  }
  await connection(); // today and this month depend on the date

  return (
    <>
      <PageHeader
        title="Payments & Outstanding"
        description="Money received, by period and method."
      />
      <PageTabs section="billing" access={ctx.access} label="Payments & Invoices" />
      <Collections sp={sp} />
    </>
  );
}

const periodOf = (sp: SP): Period => ((PERIODS as readonly string[]).includes(String(sp.period)) ? (sp.period as Period) : "month");

async function Collections({ sp }: { sp: SP }) {
  const period = periodOf(sp);
  const o = await collectionsOverview(period);
  const label = PERIOD_LABELS[period];

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Collected" value={formatINR(o.collected.value / 100)} hint={`${label} · ${plural(o.collected.n, "receipt")}`} />
        <StatCard label="Today" value={formatINR(o.today.value / 100)} hint={plural(o.today.n, "receipt")} />
        <StatCard
          label="Collection Rate"
          value={o.rate == null ? "—" : `${o.rate}%`}
          hint={o.rate == null ? `No invoices issued ${label.toLowerCase()}` : `Paid share of ${formatINR(o.issuedValue / 100)} issued ${label.toLowerCase()}`}
        />
        <StatCard label="Pending Dues" value={formatINR(o.pending.value / 100)} hint={plural(o.pending.n, "invoice")} />
      </div>
      <TabsRow filters={<PeriodSelect value={period} />} />
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Collected by Month</CardTitle>
          </CardHeader>
          <CardContent>
            {o.trend.every((t) => t.value === 0) ? (
              <p className="text-sm text-muted-foreground">No payments in the last six months.</p>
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
                    <Link href={`/payments/receipts/${p.id}`} {...NEW_TAB} className="font-mono whitespace-nowrap text-primary hover:underline">
                      {p.receiptNumber}
                    </Link>
                  </TableCell>
                  <TableCell>{p.customerName}</TableCell>
                  <TableCell className="font-mono text-sm">{p.invoices.join(", ")}</TableCell>
                  <TableCell>
                    {PAYMENT_METHODS[p.method]}
                    {p.reference && <div className="text-xs text-muted-foreground">{p.reference}</div>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDateTime(p.receivedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatINR(p.amount / 100)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
