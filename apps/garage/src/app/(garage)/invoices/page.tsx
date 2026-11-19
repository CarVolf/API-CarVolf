import type { Metadata } from "next";
import { TabsRow } from "@/components/layout/tabs-row";
import Link from "next/link";
import { connection } from "next/server";
import { Plus } from "lucide-react";
import { ExportCsvButton } from "@/components/data-table/export-button";
import { Pagination } from "@/components/data-table/pagination";
import { TableToolbar } from "@/components/data-table/table-toolbar";
import { UrlSelectFilter } from "@/components/data-table/url-select-filter";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/layout/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateRangeFilter } from "@/features/invoices/date-range-filter";
import { InvoicesTable } from "@/features/invoices/invoices-table";
import { INVOICE_SORT, invoiceStats, listInvoices } from "@/features/invoices/queries";
import { INVOICE_FILTERS, INVOICE_KIND_LABELS, INVOICE_KINDS } from "@/features/invoices/schemas";
import { can } from "@/lib/access";
import { formatINR, formatNumber } from "@/lib/format";
import { parseListParams } from "@/lib/list-params";
import { requireModule } from "@/server/auth/session";
import { invoiceTag } from "@/config/status";
import { SectionTabs } from "@/components/layout/section-tabs";

export const metadata: Metadata = { title: "Invoices" };

const STATUS_OPTIONS = INVOICE_FILTERS.map((s) => ({ value: s, label: invoiceTag[s].label }));
const KIND_OPTIONS = INVOICE_KINDS.map((k) => ({ value: k, label: INVOICE_KIND_LABELS[k] }));

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function InvoicesPage({ searchParams }: Props) {
  const ctx = await requireModule("invoices");
  const sp = await searchParams;
  await connection(); // "this month" and "overdue" depend on today's date
  const params = parseListParams(sp, INVOICE_SORT);
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const filters = { status: str("status"), kind: str("kind"), from: str("from"), to: str("to") };
  const [{ rows, total }, stats] = await Promise.all([listInvoices(params, filters), invoiceStats()]);
  const canCreate = can(ctx.access, "invoices", "create");
  const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n === 1 ? "" : "s"}`;

  return (
    <>
      <PageHeader
        title="Invoices"
        description={`Tax invoices and payment memos at ${ctx.branch.name}. Job invoices are drafted when QC passes.`}
      />
      <TabsRow
        actions={
          <>
            <ExportCsvButton href="/invoices/export" params={sp} access={ctx.access} module="invoices" />
            {canCreate && (
              <Button nativeButton={false} render={<Link href="/invoices/new" />}>
                <Plus />
                Create Counter Sale
              </Button>
            )}
          </>
        }
      >
        <SectionTabs entry="billing" access={ctx.access} label="Payments & Invoices" className="mb-0" />
      </TabsRow>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Issued This Month" value={formatINR(stats.issued.value / 100)} hint={plural(stats.issued.n, "invoice")} />
        <StatCard label="Collected This Month" value={formatINR(stats.collected / 100)} />
        <StatCard label="Outstanding" value={formatINR(stats.outstanding.value / 100)} hint={plural(stats.outstanding.n, "invoice")} />
        <StatCard label="Overdue" value={formatINR(stats.overdue.value / 100)} hint={plural(stats.overdue.n, "invoice")} />
      </div>
      <Card className="gap-0 py-0">
        <TableToolbar placeholder="Invoice no., Job ID, customer, mobile or registration">
          <UrlSelectFilter param="status" label="Status" options={STATUS_OPTIONS} />
          <UrlSelectFilter param="kind" label="Kind" options={KIND_OPTIONS} />
          <DateRangeFilter />
        </TableToolbar>
        <InvoicesTable rows={rows} filtered={Boolean(params.q || filters.status || filters.kind || filters.from || filters.to)} canCreate={canCreate} />
        <Pagination total={total} page={params.page} size={params.size} />
      </Card>
    </>
  );
}
