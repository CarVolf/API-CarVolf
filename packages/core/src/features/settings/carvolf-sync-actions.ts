"use server";

import { eq } from "drizzle-orm";
import { db } from "../../server/db";
import { updateGarageTags } from "../../server/cache-tags";
import { garage, role, taxRate } from "@bms-carvolf/database/schema";
import { logActivity } from "../../server/audit";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import type { ActionResult } from "../../lib/action";
import { sanitizePermissions } from "@bms-carvolf/authorization/access";
import { taxDefaults } from "../platform/console-settings/store";
import { roleEditRefusal } from "../staff/rules";
import { missingRoleTemplates, missingTaxDefaults } from "./carvolf-sync";

/*
 * Sync With CarVolf: pull in the CarVolf defaults a garage is missing. Both actions only add;
 * the garage's own roles and tax rates (and its changes to them) are never touched. Parts use
 * features/inventory/parts/import-actions.ts → importAllInventoryItems.
 */

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const names = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/**
 * Add the default roles (role templates) the garage doesn't have, with the template's rights.
 * Same rule as creating a role from another: anyone but a Garage Admin may add only roles whose
 * rights are within their own.
 */
export async function addMissingDefaultRoles(): Promise<ActionResult<{ added: string[] }>> {
  let ctx;
  try {
    ctx = await assertCan("staff", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const g = ctx.garage.id;
  const actor = { roleKey: ctx.staff?.roleKey, permissions: ctx.access.permissions };
  const added = await db.transaction(async (tx) => {
    // One garage at a time, so two admins clicking together don't both log the same roles.
    await tx.select({ id: garage.id }).from(garage).where(eq(garage.id, g)).for("update");
    const have = (await tx.select({ key: role.key }).from(role).where(eq(role.garageId, g))).map((r) => r.key);
    const missing = missingRoleTemplates(have);
    const refused = missing.filter((t) => roleEditRefusal(actor, t.key === "garage_admin" ? t.key : "", sanitizePermissions(t.permissions)));
    if (refused.length) throw new ForbiddenError(`Only a Garage Admin can add ${names(refused.map((t) => t.name))}: it has rights you don't have yourself.`);
    if (!missing.length) return [];
    await tx.insert(role).values(missing.map((t) => ({ garageId: g, key: t.key, name: t.name, description: t.description, isSystem: true, permissions: t.permissions })));
    await logActivity(tx, ctx, {
      action: "create",
      entityType: "role",
      summary: `Added CarVolf default ${missing.length === 1 ? "role" : "roles"} ${names(missing.map((t) => t.name))}`,
      after: { roles: missing.map((t) => t.key) },
    });
    return missing.map((t) => t.name);
  }).catch((err: unknown) => {
    if (err instanceof ForbiddenError) return err;
    throw err;
  });
  if (added instanceof ForbiddenError) return { ok: false, message: added.message };
  if (!added.length) return { ok: true, data: { added }, message: "You already have every default role." };
  updateGarageTags(g, "roles");
  return { ok: true, data: { added }, message: `Added ${names(added)}.` };
}

/**
 * Add CarVolf's default tax rates for categories the garage has no rate for. A garage that already
 * has a default rate keeps it; otherwise CarVolf's default category becomes the default.
 */
export async function addMissingTaxRates(): Promise<ActionResult<{ added: string[] }>> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const g = ctx.garage.id;
  const added = await db.transaction(async (tx) => {
    await tx.select({ id: garage.id }).from(garage).where(eq(garage.id, g)).for("update");
    const have = await tx.select({ category: taxRate.category, isDefault: taxRate.isDefault }).from(taxRate).where(eq(taxRate.garageId, g));
    const missing = missingTaxDefaults(await taxDefaults(tx), have.map((r) => r.category));
    if (!missing.length) return [];
    const hasDefault = have.some((r) => r.isDefault);
    await tx.insert(taxRate).values(missing.map((d) => ({ garageId: g, category: d.category, hsnSac: d.hsnSac, rate: d.rate, isDefault: d.isDefault && !hasDefault })));
    await logActivity(tx, ctx, {
      action: "create",
      entityType: "tax_rate",
      summary: `Added CarVolf default tax ${missing.length === 1 ? "rate" : "rates"} for ${names(missing.map((d) => d.category))}`,
      after: { categories: missing.map((d) => d.category) },
    });
    return missing.map((d) => d.category);
  });
  if (!added.length) return { ok: true, data: { added }, message: "You already have a rate for every CarVolf category." };
  updateGarageTags(g, "tax");
  return { ok: true, data: { added }, message: `Added tax ${added.length === 1 ? "rate" : "rates"} for ${names(added)}.` };
}
