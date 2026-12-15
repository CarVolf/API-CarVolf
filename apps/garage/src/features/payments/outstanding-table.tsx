"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, IndianRupee, Wallet } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { PresenceFor } from "@bms-carvolf/ui/presence-for";
import { formatDate, formatINR } from "@bms-carvolf/utils/format";
import { formatMobile } from "@bms-carvolf/core/lib/validation";
import { RecordPaymentDialog } from "./record-payment-dialog";
import type { OutstandingRow } from "@bms-carvolf/core/features/payments/queries";
import { REMIND_NOTE_ID, type PayableInvoice } from "@bms-carvolf/core/features/payments/schemas";
import { invoiceTag } from "@bms-carvolf/core/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<OutstandingRow>();

export function OutstandingTable({
  rows,
  payables,
  filtered,
  canCollect,
  canPayLater,
}: {
  rows: OutstandingRow[];
  /** Every open invoice per customer on this page, for the Collect dialog. */
  payables: Record<string, PayableInvoice[]>;
  filtered: boolean;
  canCollect: boolean;
  canPayLater: boolean;
}) {
  const router = useRouter();
  const [collect, setCollect] = useState<OutstandingRow | null>(null);

  const columns: Columns<OutstandingRow> = [
    col.accessor("customerName", {
      header: "Customer & Vehicle",
      cell: ({ row }) => (
        <div className="min-w-0">
          <div>{row.original.customerName}</div>
          <div className="text-xs text-muted-foreground">
            {row.original.registrationNo ? (
              <>
                {row.original.vehicle} · <span className="font-mono">{row.original.registrationNo}</span>
              </>
            ) : (
              <span className="tabular-nums">{formatMobile(row.original.customerPhone)}</span>
            )}
          </div>
        </div>
      ),
    }),
    col.accessor("number", {
      header: "Invoice",
      cell: ({ row }) => (
        <Link href={`/invoices/${row.original.id}`} className="font-mono whitespace-nowrap text-primary hover:underline">
          {row.original.number}
        </Link>
      ),
    }),
    col.accessor("dueDate", {
      header: "Due",
      cell: ({ row }) => (
        <span className="inline-flex flex-wrap items-center gap-1 whitespace-nowrap">
          {row.original.dueDate ? formatDate(row.original.dueDate) : "—"}
          {row.original.payLater && <StatusBadge tone={invoiceTag.pay_later.color}>{invoiceTag.pay_later.label}</StatusBadge>}
        </span>
      ),
    }),
    col.accessor("daysOverdue", {
      header: "Days Overdue",
      cell: ({ row }) => (row.original.daysOverdue > 0 ? <span className="text-destructive">{row.original.daysOverdue}</span> : <span className="text-muted-foreground">Not due</span>),
    }),
    col.accessor("due", { header: "Amount Due", cell: ({ row }) => formatINR(row.original.due / 100) }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canCollect && (
            <Button size="sm" variant="outline" onClick={() => setCollect(row.original)}>
              <IndianRupee />
              Collect
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled aria-describedby={REMIND_NOTE_ID}>
            <BellRing />
            Remind
          </Button>
        </div>
      ),
    }),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        onRowClick={(r) => router.push(`/invoices/${r.id}`)}
        caption="Outstanding invoices"
        meta={{
          customerName: { sortKey: "customer" },
          dueDate: { sortKey: "due" },
          daysOverdue: { align: "right", className: "tabular-nums" },
          due: { align: "right", sortKey: "amount", className: "tabular-nums" },
          actions: { align: "right" },
        }}
        empty={
          filtered ? (
            <EmptyState icon={Wallet} title="No dues match" description="Try an invoice number, customer, mobile or registration, or clear the ageing filter." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={Wallet} title="Nothing outstanding" description="Every issued invoice at this branch is paid." />
          )
        }
      />
      <PresenceFor value={collect}>
        {(row, o) => (
          <RecordPaymentDialog
            key={row.id}
            open={o}
            onOpenChange={(next) => !next && setCollect(null)}
            customerId={row.customerId}
            customerName={row.customerName}
            invoices={payables[row.customerId] ?? []}
            preselect={[row.id]}
            canPayLater={canPayLater}
          />
        )}
      </PresenceFor>
    </>
  );
}
