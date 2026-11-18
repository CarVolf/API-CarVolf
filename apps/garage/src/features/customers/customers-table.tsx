"use client";

import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatINR, formatRelativeDate } from "@/lib/format";
import { formatMobile } from "@/lib/validation";
import { CUSTOMER_TYPE_LABELS } from "./schemas";
import type { CustomerRow } from "./queries";
import { markerColor } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<CustomerRow>();

const columns: Columns<CustomerRow> = [
  col.accessor("name", {
    header: "Customer",
    cell: ({ row }) => (
      <div>
        <div className="txt-compact-small-plus">{row.original.name}</div>
        <div className="txt-compact-xsmall text-ui-fg-muted">
          <span className="font-mono">{row.original.code}</span>
          {row.original.companyName ? ` · ${row.original.companyName}` : ""}
        </div>
      </div>
    ),
  }),
  col.accessor("phone", { header: "Mobile", cell: ({ row }) => <span className="txt-numeric">{formatMobile(row.original.phone)}</span> }),
  col.accessor("type", {
    header: "Type",
    cell: ({ row }) => {
      const t = row.original.type;
      return <Badge color={markerColor}>{CUSTOMER_TYPE_LABELS[t]}</Badge>;
    },
  }),
  col.accessor("city", { header: "City", cell: ({ row }) => row.original.city ?? "—" }),
  col.accessor("vehicles", { header: "Vehicles" }),
  col.accessor("lastVisit", { header: "Last Visit", cell: ({ row }) => (row.original.lastVisit ? formatRelativeDate(row.original.lastVisit) : "—") }),
  col.accessor("lifetimeSpend", { header: "Lifetime Spend", cell: ({ row }) => formatINR(row.original.lifetimeSpend / 100) }),
];

export function CustomersTable({ rows, filtered, canCreate, createAction }: { rows: CustomerRow[]; filtered: boolean; canCreate: boolean; createAction?: React.ReactNode }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/customers/${r.id}`)}
      caption="Customers"
      meta={{
        name: { sortKey: "name" },
        vehicles: { align: "right" },
        lastVisit: { sortKey: "visit" },
        lifetimeSpend: { align: "right" },
      }}
      empty={
        filtered ? (
          <EmptyState icon={Users} title="No customers match" description="Try a name, mobile number, customer code or registration." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Users}
            title="No customers yet"
            description={canCreate ? "Add your first customer, or create one during check-in." : "Customers appear here once the front desk adds them."}
            action={canCreate ? createAction : undefined}
          />
        )
      }
    />
  );
}
