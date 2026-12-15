"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheckBig } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { invoiceStatus } from "@bms-carvolf/core/config/status";
import { formatDate, formatINR } from "@bms-carvolf/utils/format";
import type { CompletedRow } from "@bms-carvolf/core/features/completed/queries";
import { RatingShareButtons } from "@/features/ratings/share-buttons";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<CompletedRow>();
const money = (paise: number) => formatINR(paise / 100);

export function PaymentStateTag({ state }: { state: CompletedRow["paymentState"] }) {
  if (state === "not_invoiced") return <span className="text-xs text-muted-foreground">Not invoiced</span>;
  const t = invoiceStatus[state];
  return <StatusBadge tone={t.color}>{t.label}</StatusBadge>;
}

export function CompletedTable({ rows, filtered }: { rows: CompletedRow[]; filtered: boolean }) {
  const router = useRouter();
  const columns: Columns<CompletedRow> = useMemo(
    () => [
      col.accessor("jobNumber", {
        header: "Job ID",
        cell: ({ row }) => (
          <Link href={`/completed/${row.original.id}`} className="font-mono whitespace-nowrap hover:underline">
            {row.original.jobNumber}
          </Link>
        ),
      }),
      col.accessor("completedAt", {
        header: "Completed",
        cell: ({ row }) => (
          <time dateTime={row.original.completedAt} className="whitespace-nowrap">
            {formatDate(row.original.completedAt)}
          </time>
        ),
      }),
      col.accessor("customer", { header: "Customer", cell: ({ row }) => <span className="text-sm font-medium">{row.original.customer}</span> }),
      col.accessor("vehicle", {
        header: "Vehicle",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="font-mono whitespace-nowrap">{row.original.registrationNo}</div>
            <div className="text-xs text-muted-foreground">{row.original.vehicle}</div>
          </div>
        ),
      }),
      col.accessor("technician", { header: "Technician", cell: ({ row }) => row.original.technician ?? <span className="text-muted-foreground">—</span> }),
      col.accessor("total", { header: "Total", cell: ({ row }) => <span className="tabular-nums whitespace-nowrap">{money(row.original.total)}</span> }),
      col.accessor("paid", { header: "Paid", cell: ({ row }) => <span className="tabular-nums whitespace-nowrap">{money(row.original.paid)}</span> }),
      col.accessor("balance", {
        header: "Balance",
        cell: ({ row }) => (
          <div className="flex flex-col items-end gap-1">
            <span className="tabular-nums whitespace-nowrap">{money(row.original.balance)}</span>
            <PaymentStateTag state={row.original.paymentState} />
          </div>
        ),
      }),
      col.display({
        id: "share",
        header: () => <span className="sr-only">Send to customer</span>,
        cell: ({ row }) => <RatingShareButtons jobId={row.original.id} />,
      }),
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/completed/${r.id}`)}
      caption="Completed services"
      meta={{
        technician: { className: "hidden lg:table-cell" },
        vehicle: { className: "hidden md:table-cell" },
        total: { align: "right", className: "hidden sm:table-cell" },
        paid: { align: "right", className: "hidden sm:table-cell" },
        balance: { align: "right" },
        share: { className: "w-32" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={CircleCheckBig} title="No completed jobs match" description="Try another year, service, technician or payment status, or clear the search." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState icon={CircleCheckBig} title="No completed jobs yet" description="Jobs appear here once the vehicle is delivered to the customer." />
        )
      }
    />
  );
}
