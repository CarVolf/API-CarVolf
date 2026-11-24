"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RotateCcw, Save } from "lucide-react";
import { StatusBadge } from "@/components/carvolf/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useUnsavedChanges } from "@/components/forms/use-unsaved-changes";
import { CURRENT_RELEASE, MODULE_GROUPS, SCREEN_MODULES, type ModuleKey } from "@/config/modules";
import type { Permissions } from "@/config/role-templates";
import { markerColor } from "@/config/status";
import { PERSON_RIGHTS, personRightsOf, trimOverrides, type PermissionOverrides, type PersonRight } from "@/lib/access";
import { saveStaffPermissions } from "./permission-actions";

const LABELS: Record<PersonRight, string> = { view: "View", edit: "Edit", delete: "Delete" };

type Props = {
  staffId: string;
  name: string;
  roleName: string;
  rolePermissions: Permissions;
  overrides: PermissionOverrides;
  /** Modules the garage uses; others aren't listed. */
  modules: readonly ModuleKey[];
  /** Why the grid is read-only (Garage Admin, own record), or null when it can be changed. */
  locked: string | null;
};

/**
 * Staff → a person → Permissions: View / Edit / Delete per module, starting from their role.
 * A changed module overrides the role for this person only; Reset to Role clears every change.
 */
export function StaffPermissions({ staffId, name, roleName, rolePermissions, overrides, modules, locked }: Props) {
  const router = useRouter();
  const [local, setLocal] = useState<PermissionOverrides>(overrides);
  const [pending, startTransition] = useTransition();
  const saved = useMemo(() => JSON.stringify(trimOverrides(rolePermissions, overrides)), [rolePermissions, overrides]);
  const trimmed = trimOverrides(rolePermissions, local);
  const dirty = JSON.stringify(trimmed) !== saved;
  const unsaved = useUnsavedChanges(dirty && !pending);
  const shown = SCREEN_MODULES.filter((m) => m.release <= CURRENT_RELEASE && modules.includes(m.key));

  const rights = (key: ModuleKey) => local[key] ?? personRightsOf(rolePermissions, key);

  function toggle(key: ModuleKey, right: PersonRight, on: boolean) {
    const set = new Set(rights(key));
    if (on) {
      set.add(right);
      set.add("view");
    } else if (right === "view") set.clear();
    else set.delete(right);
    setLocal((prev) => ({ ...prev, [key]: PERSON_RIGHTS.filter((r) => set.has(r)) }));
  }

  function save(next: PermissionOverrides) {
    startTransition(async () => {
      const r = await saveStaffPermissions(staffId, next as Record<string, string[]>);
      if (!r.ok) {
        toast.error(r.message ?? "Couldn't save the permissions.");
        return;
      }
      unsaved.markSaved();
      setLocal(trimOverrides(rolePermissions, next));
      toast.success(r.message ?? "Saved.");
      router.refresh();
    });
  }

  const custom = Object.keys(trimmed).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {locked ??
          `${name} starts with the ${roleName} role's permissions. A change here applies to ${name} only. Edit also covers adding records.`}
      </p>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <Table label={`Permissions for ${name}`}>
          <TableHeader>
            <TableRow>
              <TableHead>Module</TableHead>
              {PERSON_RIGHTS.map((r) => (
                <TableHead key={r} className="w-20 text-center">
                  {LABELS[r]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          {MODULE_GROUPS.map((g) => {
            const mods = shown.filter((m) => m.group === g.key);
            if (!mods.length) return null;
            return (
              <TableBody key={g.key}>
                <TableRow className="bg-background [tbody_&]:hover:bg-background">
                  <th colSpan={PERSON_RIGHTS.length + 1} scope="colgroup" className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                    {g.label}
                  </th>
                </TableRow>
                {mods.map((m) => (
                  <TableRow key={m.key}>
                    <th scope="row" className="px-4 py-3 text-left align-middle font-normal">
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground">{m.label}</span>
                        {m.key in trimmed && <StatusBadge tone={markerColor}>Custom</StatusBadge>}
                      </span>
                    </th>
                    {PERSON_RIGHTS.map((r) => (
                      <TableCell key={r} className="text-center [&:has([role=checkbox])]:pr-4">
                        <Checkbox
                          aria-label={`${m.label}: ${LABELS[r]}`}
                          checked={rights(m.key).includes(r)}
                          disabled={Boolean(locked) || pending}
                          onCheckedChange={(on) => toggle(m.key, r, Boolean(on))}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            );
          })}
        </Table>
      </div>

      {!locked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" disabled={pending || custom === 0} onClick={() => setLocal({})}>
            <RotateCcw />
            Reset to Role
          </Button>
          <Button disabled={pending || !dirty} onClick={() => save(trimmed)}>
            <Save />
            {pending ? "Saving…" : "Save Permissions"}
          </Button>
        </div>
      )}
      {unsaved.dialog}
    </div>
  );
}
