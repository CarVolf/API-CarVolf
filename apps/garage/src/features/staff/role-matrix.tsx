"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronRight, RotateCcw, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FormField } from "@/components/forms/form-field";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { CURRENT_RELEASE, MODULE_GROUPS, MODULES, RIGHTS, type ModuleKey, type Right } from "@/config/modules";
import type { Permissions } from "@/config/role-templates";
import { deleteRole, resetRoleToTemplate, saveRole } from "./role-actions";
import { normalizePermissions } from "./rules";
import { markerColor } from "@/config/status";
import { useKept } from "@/components/ui/presence-for";

const RIGHT_LABELS: Record<Right, string> = { view: "View", create: "Create", edit: "Edit", delete: "Delete", export: "Export", settings: "Settings" };

type Props = {
  role: { id: string; key: string; name: string; description: string | null; isSystem: boolean; permissions: Permissions };
  /** Modules the garage's plan includes; others are marked "Not in plan". */
  enabledModules: readonly ModuleKey[];
  assignedCount: number;
  isAdminRole: boolean;
};

type Mod = (typeof MODULES)[number];

export function RoleMatrix({ role, enabledModules, assignedCount, isAdminRole }: Props) {
  const router = useRouter();
  const [perms, setPerms] = useState<Permissions>(role.permissions);
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description ?? "");
  const [confirm, setConfirm] = useState<"reset" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = useMemo(
    () => JSON.stringify(normalizePermissions(perms)) !== JSON.stringify(normalizePermissions(role.permissions)) || name !== role.name || description !== (role.description ?? ""),
    [perms, role, name, description],
  );
  const unsaved = useUnsavedChanges(dirty && !pending);

  const current = MODULES.filter((m) => m.release <= CURRENT_RELEASE);
  const later = MODULES.filter((m) => m.release > CURRENT_RELEASE);

  function has(key: ModuleKey, right: Right) {
    return perms[key]?.includes(right) ?? false;
  }

  function setRight(key: ModuleKey, right: Right, on: boolean) {
    setPerms((prev) => {
      const set = new Set(prev[key] ?? []);
      if (on) {
        set.add(right);
        set.add("view");
      } else if (right === "view") set.clear();
      else set.delete(right);
      return { ...prev, [key]: RIGHTS.filter((r) => set.has(r)) };
    });
  }

  function setRow(key: ModuleKey, on: boolean) {
    setPerms((prev) => ({ ...prev, [key]: on ? [...RIGHTS] : [] }));
  }

  function run(fn: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) {
    startTransition(async () => {
      const r = await fn();
      setConfirm(null);
      if (!r.ok) {
        toast.error(r.message ?? "Couldn't save the role.");
        return;
      }
      toast.success(r.message ?? "Saved.");
      if (after) after();
      else router.refresh();
    });
  }

  function rows(mods: readonly Mod[]) {
    return mods.map((m) => {
      const all = RIGHTS.every((r) => has(m.key, r));
      const some = RIGHTS.some((r) => has(m.key, r));
      const locked = isAdminRole;
      return (
        <TableRow key={m.key}>
          <th scope="row" className="px-4 py-3 text-left align-middle font-normal">
            <label className="flex items-center gap-2">
              <Checkbox
                aria-label={`All rights for ${m.label}`}
                checked={all}
                indeterminate={some && !all}
                disabled={locked}
                onCheckedChange={(on) => setRow(m.key, Boolean(on))}
              />
              <span className="txt-compact-small-plus text-ui-fg-base">{m.label}</span>
              {!enabledModules.includes(m.key) && <Badge color={markerColor}>Not in Plan</Badge>}
            </label>
          </th>
          {RIGHTS.map((r) => (
            <TableCell key={r} className="text-center [&:has([role=checkbox])]:pr-4">
              <Checkbox
                aria-label={`${m.label}: ${RIGHT_LABELS[r]}`}
                checked={has(m.key, r)}
                disabled={locked}
                onCheckedChange={(on) => setRight(m.key, r, Boolean(on))}
              />
            </TableCell>
          ))}
        </TableRow>
      );
    });
  }

  const head = (
    <TableHeader>
      <TableRow>
        <TableHead>Module</TableHead>
        {RIGHTS.map((r) => (
          <TableHead key={r} className="w-20 text-center">
            {RIGHT_LABELS[r]}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );

  // Keep showing the last value while the dialog fades out after it is cleared.
  const keptConfirm = useKept(confirm);
  return (
    <div className="flex flex-col gap-4">
      {!role.isSystem && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Role Name" required>
            {(p) => <Input {...p} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}
          </FormField>
          <FormField label="Description">
            {(p) => <Input {...p} value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} />}
          </FormField>
        </div>
      )}
      {isAdminRole && (
        <p className="rounded-inner bg-ui-bg-subtle p-3 txt-compact-small text-ui-fg-subtle">
          Garage Admin always has every right, so the garage can never lock itself out.
        </p>
      )}

      <div className="overflow-hidden rounded-card hairline border-ui-border-base bg-ui-bg-base">
        <Table label={`Permissions for ${role.name}`}>
          <caption className="sr-only">Permissions for {role.name}</caption>
          {head}
          {MODULE_GROUPS.map((g) => {
            const mods = current.filter((m) => m.group === g.key);
            if (!mods.length) return null;
            return (
              <TableBody key={g.key}>
                <TableRow className="bg-ui-bg-subtle [tbody_&]:hover:bg-ui-bg-subtle">
                  <th colSpan={RIGHTS.length + 1} scope="colgroup" className="px-4 py-2 text-left txt-compact-xsmall-plus text-ui-fg-muted">
                    {g.label}
                  </th>
                </TableRow>
                {rows(mods)}
              </TableBody>
            );
          })}
        </Table>
      </div>

      {later.length > 0 && (
        <details className="group rounded-card hairline border-ui-border-base bg-ui-bg-base">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 txt-compact-small-plus text-ui-fg-base">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
            Later Releases
            <span className="txt-compact-small text-ui-fg-muted">{later.length} modules not built yet</span>
          </summary>
          <div className="hairline-t border-ui-border-base">
            <Table label="Permissions for modules in later releases">
              <caption className="sr-only">Permissions for modules in later releases</caption>
              {head}
              <TableBody>{rows(later)}</TableBody>
            </Table>
          </div>
        </details>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {role.isSystem && !isAdminRole && (
            <Button variant="secondary" disabled={pending} onClick={() => setConfirm("reset")}>
              <RotateCcw />
              Reset to Template
            </Button>
          )}
          {!role.isSystem && (
            <Button
              variant="transparent"
              disabled={pending || assignedCount > 0}
              title={assignedCount > 0 ? "Move assigned staff to another role first." : undefined}
              onClick={() => setConfirm("delete")}
            >
              <Trash2 />
              Delete Role
            </Button>
          )}
        </div>
        {!isAdminRole && (
          <Button
            disabled={pending || !dirty}
            onClick={() =>
              run(() => saveRole(role.id, { permissions: perms, ...(role.isSystem ? {} : { name, description }) }))
            }
          >
            <Save />
            {pending ? "Saving…" : "Save Permissions"}
          </Button>
        )}
      </div>

      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{keptConfirm === "delete" ? `Delete ${role.name}?` : `Reset ${role.name} to its template?`}</DialogTitle>
            <DialogDescription>
              {keptConfirm === "delete"
                ? "The role is removed for good. No staff have it."
                : `Permissions go back to the CarVolf defaults. ${assignedCount} staff with this role get the change on their next page load.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="transparent" />}>Cancel</DialogClose>
            {keptConfirm === "delete" ? (
              <Button
                variant="danger"
                disabled={pending}
                onClick={() =>
                  run(
                    () => deleteRole(role.id),
                    () => {
                      unsaved.markSaved();
                      router.push("/staff/roles");
                    },
                  )
                }
              >
                Delete Role
              </Button>
            ) : (
              <Button disabled={pending} onClick={() => run(() => resetRoleToTemplate(role.id))}>
                Reset to Template
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {unsaved.dialog}
    </div>
  );
}
