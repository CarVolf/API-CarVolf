"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { role, staff } from "@/server/db/schema";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import { sanitizeOverrides, sanitizePermissions, trimOverrides } from "@/lib/access";
import type { ActionResult } from "@/lib/action";
import { ADMIN_ROLE_KEY } from "./rules";

/*
 * Staff → a person → Permissions: View / Edit / Delete per module for one person, replacing
 * their role's rights for those modules. Needs the staff Settings right (the same right that
 * edits roles). Nobody changes their own permissions, and Garage Admins always keep every right.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `overrides` holds only the modules that differ from the role; pass {} to go back to the role. */
export async function saveStaffPermissions(staffId: string, overrides: Record<string, string[]>): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("staff", "settings");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!UUID.test(staffId)) return { ok: false, message: "This staff member no longer exists." };
  if (staffId === ctx.staff.id) return { ok: false, message: "You can't change your own permissions. Ask another admin." };
  const g = ctx.garage.id;

  return db.transaction(async (tx): Promise<ActionResult> => {
    const [row] = await tx
      .select({ name: staff.name, before: staff.permissionOverrides, roleKey: role.key, roleName: role.name, rolePermissions: role.permissions })
      .from(staff)
      .leftJoin(role, and(eq(role.id, staff.roleId), eq(role.garageId, g)))
      .where(and(eq(staff.id, staffId), eq(staff.garageId, g), isNull(staff.deletedAt)));
    if (!row) return { ok: false, message: "This staff member no longer exists." };
    if (row.roleKey === ADMIN_ROLE_KEY) return { ok: false, message: "Garage Admins always have every right, so their permissions can't be changed." };
    if (!row.roleKey) return { ok: false, message: "Give this person a role first, then adjust their permissions." };

    const next = trimOverrides(sanitizePermissions(row.rolePermissions), sanitizeOverrides(overrides));
    const value = Object.keys(next).length ? next : null;
    await tx.update(staff).set({ permissionOverrides: value }).where(and(eq(staff.id, staffId), eq(staff.garageId, g)));
    await logActivity(tx, ctx, {
      action: "update",
      entityType: "staff",
      entityId: staffId,
      summary: value ? `Changed permissions for ${row.name}` : `Reset permissions for ${row.name} to the ${row.roleName} role`,
      before: { permissionOverrides: row.before ?? null },
      after: { permissionOverrides: value },
    });
    revalidatePath(`/staff/${staffId}`);
    return { ok: true, data: undefined, message: value ? `Saved. ${row.name} gets the change on their next page load.` : `${row.name} is back to the ${row.roleName} role's permissions.` };
  });
}
