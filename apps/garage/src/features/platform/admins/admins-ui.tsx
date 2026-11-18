"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Copy, MoreHorizontal, UserCog, UserPlus } from "lucide-react";
import { columnHelper, DataTable, type Columns } from "@/components/data-table/data-table";
import { FormSelect } from "@/components/forms/fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {PresenceFor, useKept } from "@/components/ui/presence-for";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PLATFORM_AREAS, type PlatformArea } from "@/config/modules";
import { formatDate } from "@/lib/format";
import { inviteAdmin, resendAdminInvite, setAdminStatus, updateAdmin } from "./actions";
import type { AdminRow } from "./queries";
import { ADMIN_ROLE_LABELS, ADMIN_ROLES, AREA_LABELS, inviteAdminSchema, updateAdminSchema, type InviteAdminInput, type InviteLink, type UpdateAdminInput } from "./schemas";
import { recordStatus, markerColor } from "@/config/status";
import { ClearFiltersButton } from "@/components/data-table/clear-filters";

const ROLE_OPTIONS = ADMIN_ROLES.map((r) => ({ value: r, label: ADMIN_ROLE_LABELS[r] }));

/** One-time set-password link. Shown once; the dialog forgets it when closed. */
function InviteLinkDialog({ name, link, onClose }: { name: string; link: InviteLink | null; onClose: () => void }) {
  // Keep showing the last value while the dialog fades out after it is cleared.
  const keptLink = useKept(link);
  return (
    <Dialog open={link !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Console Access for {name}</DialogTitle>
          <DialogDescription>{keptLink?.message}</DialogDescription>
        </DialogHeader>
        {keptLink?.url && (
          <div className="flex gap-2">
            <Input aria-label="Set-password keptLink" readOnly value={keptLink.url} className="font-mono" onFocus={(e) => e.currentTarget.select()} />
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(keptLink.url!);
                  toast.success("Link copied.");
                } catch {
                  toast.error("Couldn't copy. Select the keptLink and copy it manually.");
                }
              }}
            >
              <Copy />
              Copy Link
            </Button>
          </div>
        )}
        {keptLink?.url && <p className="txt-compact-xsmall text-ui-fg-muted">The keptLink isn&apos;t shown again. Use Resend Invite for a new one.</p>}
        <DialogFooter>
          <DialogClose render={<Button />}>Done</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AreaPicker({ control, disabled }: { control: Control<{ areas: PlatformArea[] }>; disabled: boolean }) {
  return (
    <Controller
      control={control}
      name="areas"
      render={({ field }) => (
        <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {PLATFORM_AREAS.map((a) => {
            const checked = disabled || (field.value ?? []).includes(a.key);
            return (
              <label key={a.key} className="flex min-h-10 items-center gap-2 txt-compact-medium text-ui-fg-base">
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(v) => {
                    const current = new Set(field.value ?? []);
                    if (v) current.add(a.key);
                    else current.delete(a.key);
                    field.onChange(PLATFORM_AREAS.map((x) => x.key).filter((k) => current.has(k)));
                  }}
                />
                {a.label}
              </label>
            );
          })}
        </div>
      )}
    />
  );
}

function AccessFields({ control, error }: { control: Control<InviteAdminInput> | Control<UpdateAdminInput>; error?: string }) {
  const c = control as unknown as Control<{ role: string; areas: PlatformArea[] }>;
  const role = useWatch({ control: c, name: "role" });
  return (
    <>
      <FormField label="Role" required help={role === "super_admin" ? "Opens every area and manages admins." : "Opens only the areas ticked below."}>
        {(p) => <FormSelect {...p} control={c} name="role" options={ROLE_OPTIONS} />}
      </FormField>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 txt-compact-medium-plus text-ui-fg-base">Areas</legend>
        <AreaPicker control={c as unknown as Control<{ areas: PlatformArea[] }>} disabled={role === "super_admin"} />
        {error && <p className="txt-compact-small text-ui-fg-error">{error}</p>}
      </fieldset>
    </>
  );
}

export function InviteAdminButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ name: string; link: InviteLink } | null>(null);
  const [pending, startTransition] = useTransition();
  const form = useForm<InviteAdminInput>({
    resolver: zodResolver(inviteAdminSchema, undefined, { raw: true }) as never,
    defaultValues: { name: "", email: "", role: "admin", areas: [] },
  });
  const { register, handleSubmit, control, formState, setError, reset } = form;
  const e = formState.errors;

  function close() {
    setOpen(false);
    reset();
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus />
        Invite Admin
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Invite Admin</DialogTitle>
            <DialogDescription>You get a one-time link to send them. They choose their own password.</DialogDescription>
          </DialogHeader>
          <form
            id="invite-admin-form"
            method="post"
            noValidate
            className="flex flex-col gap-4"
            onSubmit={handleSubmit((v) =>
              startTransition(async () => {
                const r = await inviteAdmin(v);
                if (!r.ok) {
                  for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof InviteAdminInput, { message: messages[0] });
                  toast.error(r.message);
                  return;
                }
                setResult({ name: v.name, link: r.data });
                close();
                router.refresh();
              }),
            )}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Name" required error={e.name?.message}>
                {(p) => <Input {...p} {...register("name")} placeholder="Priya Sharma" autoComplete="off" />}
              </FormField>
              <FormField label="Email" required error={e.email?.message} help="Their sign-in ID">
                {(p) => <Input {...p} {...register("email")} type="email" placeholder="priya@carvolf.in" autoComplete="off" />}
              </FormField>
            </div>
            <AccessFields control={control} error={e.areas?.message} />
          </form>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            <Button type="submit" form="invite-admin-form" disabled={pending}>
              {pending ? "Inviting…" : "Invite Admin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <InviteLinkDialog name={result?.name ?? ""} link={result?.link ?? null} onClose={() => setResult(null)} />
    </>
  );
}

function EditAccessDialog({ row, open, onClose }: { row: AdminRow; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { handleSubmit, control, formState, setError } = useForm<UpdateAdminInput>({
    resolver: zodResolver(updateAdminSchema, undefined, { raw: true }) as never,
    defaultValues: { role: row.role, areas: row.areas },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Access for {row.name}</DialogTitle>
          <DialogDescription>{row.email}</DialogDescription>
        </DialogHeader>
        <form
          id="edit-admin-form"
          method="post"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((v) =>
            startTransition(async () => {
              const r = await updateAdmin(row.id, v);
              if (!r.ok) {
                for (const [field, messages] of Object.entries(r.fieldErrors ?? {})) setError(field as keyof UpdateAdminInput, { message: messages[0] });
                toast.error(r.message);
                return;
              }
              toast.success(r.message ?? "Saved.");
              onClose();
              router.refresh();
            }),
          )}
        >
          <AccessFields control={control} error={formState.errors.areas?.message} />
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button type="submit" form="edit-admin-form" disabled={pending}>
            {pending ? "Saving…" : "Save Access"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusDialog({ row, open, onClose }: { row: AdminRow; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const disabling = row.status !== "disabled";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{disabling ? `Disable console access for ${row.name}?` : `Enable console access for ${row.name}?`}</DialogTitle>
          <DialogDescription>
            {disabling
              ? "They can't open the console from their next request. Their login stays, so any garage work they do is unaffected."
              : row.hasPassword
                ? "They can open the console again with their existing password."
                : "They haven't set a password yet, so they return to Invited. Resend the invite afterwards."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
          <Button
            variant={disabling ? "danger" : "primary"}
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await setAdminStatus(row.id, disabling ? "disabled" : "active");
                if (!r.ok) {
                  toast.error(r.message);
                  return;
                }
                toast.success(r.message ?? "Saved.");
                onClose();
                router.refresh();
              })
            }
          >
            {disabling ? "Disable Access" : "Enable Access"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const col = columnHelper<AdminRow>();

export function AdminsTable({ rows, filtered, canManage, selfUserId }: { rows: AdminRow[]; filtered: boolean; canManage: boolean; selfUserId: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<AdminRow | null>(null);
  const [statusFor, setStatusFor] = useState<AdminRow | null>(null);
  const [link, setLink] = useState<{ name: string; link: InviteLink } | null>(null);
  const [, startTransition] = useTransition();

  const columns = useMemo<Columns<AdminRow>>(() => {
    function resend(row: AdminRow) {
      startTransition(async () => {
        const r = await resendAdminInvite(row.id);
        if (!r.ok) {
          toast.error(r.message);
          return;
        }
        setLink({ name: row.name, link: r.data });
        router.refresh();
      });
    }
    const base: Columns<AdminRow> = [
      col.accessor("name", {
        header: "Name",
        cell: ({ row }) => (
          <div>
            <div className="flex items-center gap-2 txt-compact-small-plus">
              {row.original.name}
              {row.original.userId === selfUserId && <Badge color={markerColor}>You</Badge>}
            </div>
            <div className="txt-compact-xsmall text-ui-fg-muted">{row.original.email}</div>
          </div>
        ),
      }),
      col.accessor("role", { header: "Role", cell: ({ row }) => ADMIN_ROLE_LABELS[row.original.role] }),
      col.accessor("areas", {
        header: "Areas",
        cell: ({ row }) =>
          row.original.role === "super_admin" ? (
            <span className="text-ui-fg-subtle">All areas</span>
          ) : (
            <div className="flex max-w-md flex-wrap gap-1">
              {row.original.areas.map((a) => (
                <Badge key={a} color={markerColor}>
                  {AREA_LABELS[a] ?? a}
                </Badge>
              ))}
            </div>
          ),
      }),
      col.accessor("status", {
        header: "Status",
        cell: ({ row }) => (
          <div>
            <Badge color={recordStatus[row.original.status].color}>{recordStatus[row.original.status].label}</Badge>
            {row.original.status === "invited" && row.original.hasPassword && <div className="mt-1 txt-compact-xsmall text-ui-fg-muted">Password set</div>}
          </div>
        ),
      }),
      col.accessor("createdAt", {
        header: "Added",
        cell: ({ row }) => (
          <div>
            <div className="txt-numeric">{formatDate(row.original.createdAt)}</div>
            {row.original.invitedByName && <div className="txt-compact-xsmall text-ui-fg-muted">by {row.original.invitedByName}</div>}
          </div>
        ),
      }),
    ];
    if (!canManage) return base;
    return [
      ...base,
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const r = row.original;
          const self = r.userId === selfUserId;
          if (self) return null;
          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="transparent" size="icon-small" aria-label={`Actions for ${r.name}`} />}>
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEditing(r)}>Edit Access</DropdownMenuItem>
                  {r.status === "invited" && <DropdownMenuItem onClick={() => resend(r)}>{r.hasPassword ? "Activate Access" : "Resend Invite"}</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  {r.status === "disabled" ? (
                    <DropdownMenuItem onClick={() => setStatusFor(r)}>Enable Access</DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem variant="destructive" onClick={() => setStatusFor(r)}>
                      Disable Access
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      }),
    ];
  }, [canManage, selfUserId, router]);

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => r.id}
        caption="Console admins"
        meta={{ name: { sortKey: "name" }, role: { sortKey: "role" }, status: { sortKey: "status" }, createdAt: { sortKey: "added" }, actions: { className: "w-16" } }}
        empty={
          filtered ? (
            <EmptyState icon={UserCog} title="No admins match" description="Try another name or email, or clear the filters." action={<ClearFiltersButton />} />
          ) : (
            <EmptyState icon={UserCog} title="No admins yet" description={canManage ? "Invite the people who run CarVolf with you." : "Super Admins invite console admins."} />
          )
        }
      />
      <PresenceFor value={editing}>{(row, o) => <EditAccessDialog row={row} open={o} onClose={() => setEditing(null)} />}</PresenceFor>
      <PresenceFor value={statusFor}>{(row, o) => <StatusDialog row={row} open={o} onClose={() => setStatusFor(null)} />}</PresenceFor>
      <InviteLinkDialog name={link?.name ?? ""} link={link?.link ?? null} onClose={() => setLink(null)} />
    </>
  );
}
