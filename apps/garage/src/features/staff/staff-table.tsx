"use client";

import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatMobile } from "@/lib/validation";
import type { StaffRow } from "./queries";
import { loginState, markerColor, recordStatus } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const col = columnHelper<StaffRow>();

const columns: Columns<StaffRow> = [
  col.accessor("name", {
    header: "Name",
    cell: ({ row }) => (
      <div>
        <div className="txt-compact-small-plus">{row.original.name}</div>
        <div className="font-mono txt-compact-xsmall text-ui-fg-muted">{row.original.employeeCode}</div>
      </div>
    ),
  }),
  col.accessor("roleName", {
    header: "Role",
    cell: ({ row }) => (
      <div>
        <div>{row.original.roleName ?? "No role"}</div>
        {row.original.designation && <div className="txt-compact-xsmall text-ui-fg-muted">{row.original.designation}</div>}
      </div>
    ),
  }),
  col.accessor("department", { header: "Department", cell: ({ row }) => row.original.department ?? "—" }),
  col.accessor("phone", { header: "Phone", cell: ({ row }) => <span className="txt-numeric">{formatMobile(row.original.phone) || "—"}</span> }),
  col.accessor("branches", { header: "Branches", cell: ({ row }) => <span className="text-ui-fg-subtle">{row.original.branches ?? "—"}</span> }),
  col.accessor("login", {
    header: "Login",
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        <Badge color={loginState[row.original.login].color}>{loginState[row.original.login].label}</Badge>
        {row.original.isDriver && <Badge color={markerColor}>Driver</Badge>}
      </div>
    ),
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => <Badge color={recordStatus[row.original.status].color}>{recordStatus[row.original.status].label}</Badge>,
  }),
];

export function StaffTable({ rows, filtered, canCreate, createAction }: { rows: StaffRow[]; filtered: boolean; canCreate: boolean; createAction?: React.ReactNode }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/staff/${r.id}`)}
      caption="Staff"
      meta={{ name: { sortKey: "name" }, roleName: { sortKey: "role" }, status: { sortKey: "status" } }}
      empty={
        filtered ? (
          <EmptyState icon={Users} title="No staff match" description="Try a name, employee code, phone or email, or clear the filters." action={<ClearFiltersButton />} />
        ) : (
          <EmptyState
            icon={Users}
            title="No staff yet"
            description={canCreate ? "Add the people who work here, with or without a login." : "Staff appear here once your Garage Admin adds them."}
            action={canCreate ? createAction : undefined}
          />
        )
      }
    />
  );
}
