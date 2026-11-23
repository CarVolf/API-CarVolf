"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { EmptyState } from "@/components/layout/empty-state";
import { formatMobile } from "@/lib/validation";
import type { StaffRow } from "./queries";
import { loginState, markerColor, recordStatus } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";
import { DeleteDialog, RowActions } from "@/features/platform/masters/ui-kit";
import { deleteStaff } from "./actions";

const col = columnHelper<StaffRow>();

const columns: Columns<StaffRow> = [
  col.accessor("name", {
    header: "Name",
    cell: ({ row }) => (
      <div>
        <div className="text-sm font-medium">{row.original.name}</div>
        <div className="font-mono text-xs text-muted-foreground">{row.original.employeeCode}</div>
      </div>
    ),
  }),
  col.accessor("roleName", {
    header: "Role",
    cell: ({ row }) => (
      <div>
        <div>{row.original.roleName ?? "No role"}</div>
        {row.original.designation && <div className="text-xs text-muted-foreground">{row.original.designation}</div>}
      </div>
    ),
  }),
  col.accessor("department", { header: "Department", cell: ({ row }) => row.original.department ?? "—" }),
  col.accessor("phone", { header: "Phone", cell: ({ row }) => <span className="tabular-nums">{formatMobile(row.original.phone) || "—"}</span> }),
  col.accessor("branches", { header: "Branches", cell: ({ row }) => <span className="text-muted-foreground">{row.original.branches ?? "—"}</span> }),
  col.accessor("login", {
    header: "Login",
    cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        <StatusBadge tone={loginState[row.original.login].color}>{loginState[row.original.login].label}</StatusBadge>
        {row.original.isDriver && <StatusBadge tone={markerColor}>Driver</StatusBadge>}
      </div>
    ),
  }),
  col.accessor("status", {
    header: "Status",
    cell: ({ row }) => <StatusBadge tone={recordStatus[row.original.status].color}>{recordStatus[row.original.status].label}</StatusBadge>,
  }),
];

export function StaffTable({
  rows,
  filtered,
  canCreate,
  createAction,
  canEdit = false,
  canDelete = false,
  selfId,
}: {
  rows: StaffRow[];
  filtered: boolean;
  canCreate: boolean;
  createAction?: React.ReactNode;
  /** Staff Edit right: a pencil on each row opens the person with the edit form. */
  canEdit?: boolean;
  /** Staff Delete right: a bin on each row (not on your own); the server re-checks the rules. */
  canDelete?: boolean;
  selfId?: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);
  const withActions = useMemo<Columns<StaffRow>>(
    () =>
      canEdit || canDelete
        ? [
            ...columns,
            col.display({
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              cell: ({ row }) => (
                <RowActions
                  label={row.original.name}
                  onEdit={canEdit ? () => router.push(`/staff/${row.original.id}?edit=1`) : undefined}
                  onDelete={canDelete && row.original.id !== selfId ? () => setDeleting({ id: row.original.id, label: row.original.name }) : undefined}
                />
              ),
            }),
          ]
        : columns,
    [canEdit, canDelete, selfId, router],
  );
  return (
    <>
    <DeleteDialog
      target={deleting}
      noun="staff member"
      description="They leave the staff list, can't sign in to this garage and stop counting toward your plan. Job cards and other records they worked on still show their name."
      onClose={() => setDeleting(null)}
      action={deleteStaff}
    />
    <DataTable
      columns={withActions}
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
    </>
  );
}
