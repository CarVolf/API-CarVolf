"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CopyPlus, Plus, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@bms-carvolf/ui/button";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@bms-carvolf/ui/dialog";
import { Input } from "@bms-carvolf/ui/input";
import { EmptyState } from "@/components/layout/empty-state";
import { FormField } from "@/components/forms/form-field";
import { FormSelect } from "@/components/forms/fields";
import type { RoleRow } from "@bms-carvolf/core/features/staff/queries";
import { createRole, duplicateRole } from "@bms-carvolf/core/features/staff/role-actions";
import { roleCreateSchema, type RoleCreateInput } from "@bms-carvolf/core/features/staff/schemas";
import { roleType } from "@bms-carvolf/core/config/status";

const col = columnHelper<RoleRow>();

function DuplicateButton({ role }: { role: RoleRow }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      aria-label={`Duplicate ${role.name}`}
      onClick={(e) => {
        e.stopPropagation();
        startTransition(async () => {
          const r = await duplicateRole(role.id);
          if (!r.ok) {
            toast.error(r.message);
            return;
          }
          toast.success(r.message);
          router.push(`/settings/roles/${r.data.id}`);
        });
      }}
    >
      <CopyPlus />
      Duplicate
    </Button>
  );
}

const columns: Columns<RoleRow> = [
  col.accessor("name", {
    header: "Role",
    cell: ({ row }) => (
      <div>
        <div className="text-sm font-medium">{row.original.name}</div>
        {row.original.description && <div className="max-w-md truncate text-xs text-muted-foreground">{row.original.description}</div>}
      </div>
    ),
  }),
  col.accessor("isSystem", {
    header: "Type",
    cell: ({ row }) => <StatusBadge tone={roleType[row.original.isSystem ? "system" : "custom"].color}>{roleType[row.original.isSystem ? "system" : "custom"].label}</StatusBadge>,
  }),
  col.accessor("moduleCount", { header: "Modules" }),
  col.accessor("staffCount", { header: "Assigned Staff" }),
  col.display({ id: "actions", header: "", cell: ({ row }) => <DuplicateButton role={row.original} /> }),
];

export function RolesTable({ rows }: { rows: RoleRow[] }) {
  const router = useRouter();
  return (
    <DataTable
      columns={columns}
      data={rows}
      getRowId={(r) => r.id}
      onRowClick={(r) => router.push(`/settings/roles/${r.id}`)}
      caption="Roles"
      meta={{ moduleCount: { align: "right" }, staffCount: { align: "right" }, actions: { align: "right" } }}
      empty={<EmptyState icon={ShieldCheck} title="No roles yet" description="Create a role, then assign it to staff." />}
    />
  );
}

export function NewRoleButton({ roles }: { roles: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<RoleCreateInput>({
    resolver: zodResolver(roleCreateSchema, undefined, { raw: true }) as never,
    defaultValues: { name: "", description: "", fromRoleId: "" },
  });
  const { register, handleSubmit, setError, control, formState } = form;
  const errors = formState.errors;

  function submit(values: RoleCreateInput) {
    startTransition(async () => {
      const r = await createRole(values);
      if (!r.ok) {
        for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof RoleCreateInput, { message: messages[0] });
        toast.error(r.message);
        return;
      }
      toast.success(r.message);
      setOpen(false);
      router.push(`/settings/roles/${r.data.id}`);
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        New Role
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Role</DialogTitle>
            <DialogDescription>Set its permissions on the next screen.</DialogDescription>
          </DialogHeader>
          <form id="role-form" method="post" onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
            <FormField label="Role Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register("name")} placeholder="Senior Technician" autoComplete="off" />}
            </FormField>
            <FormField label="Description" error={errors.description?.message}>
              {(p) => <Input {...p} {...register("description")} />}
            </FormField>
            <FormField label="Start From" error={errors.fromRoleId?.message}>
              {(p) => (
                <FormSelect
                  {...p}
                  control={control}
                  name="fromRoleId"
                  options={[{ value: "", label: "No permissions" }, ...roles.map((r) => ({ value: r.id, label: `Copy of ${r.name}` }))]}
                  placeholder="No permissions"
                />
              )}
            </FormField>
          </form>
          <DialogFooter>
            <DialogClose asChild><Button variant="ghost">Cancel</Button></DialogClose>
            <Button type="submit" form="role-form" disabled={pending}>
              {pending ? "Creating…" : "Create Role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
