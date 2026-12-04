"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { inventoryMaster, inventoryMasterFit, part, partCategoryMaster } from "@bms-carvolf/database/schema";
import { db } from "@/server/db";
import { partNumberPrefix, suggestPartNumber } from "@/features/inventory/parts/stock-helpers";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { countOf, deleteMaster, plural, refused, saveMaster, UUID_RE } from "./server";
import { inventoryItemSchema, type InventoryItemInput } from "./schemas";

/** Create or update an Inventory Master item and the models it fits. Garages' imported copies don't change. */
export async function saveInventoryItem(id: string | null, input: InventoryItemInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = inventoryItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const { modelIds, ...v } = parsed.data;
  const generated = !v.partNumber;
  if (generated) {
    if (id && UUID_RE.test(id)) {
      // A cleared number keeps the one the item has: garages' copies carry it.
      const [cur] = await db.select({ n: inventoryMaster.partNumber }).from(inventoryMaster).where(eq(inventoryMaster.id, id));
      v.partNumber = cur?.n ?? "";
    }
    if (!v.partNumber) v.partNumber = await nextMasterNumber(v.categoryId);
  }
  const fits = v.isUniversal ? [] : [...new Set(modelIds)].sort();
  return saveMaster(ctx, {
    table: inventoryMaster,
    entityType: "inventory_master",
    noun: "item",
    id,
    values: v,
    label: `${v.name} (${v.partNumber})`,
    conflict: async (tx) => {
      const [dup] = await tx
        .select({ id: inventoryMaster.id })
        .from(inventoryMaster)
        .where(and(sql`upper(${inventoryMaster.partNumber}) = ${v.partNumber}`, id && UUID_RE.test(id) ? ne(inventoryMaster.id, id) : undefined))
        .limit(1);
      if (!dup) return null;
      return { partNumber: [generated ? `Another item just took ${v.partNumber}. Save again for the next number.` : `${v.partNumber} is already in the Inventory Master.`] };
    },
    children: async (tx, itemId) => {
      const before = (await tx.select({ m: inventoryMasterFit.vehicleModelId }).from(inventoryMasterFit).where(eq(inventoryMasterFit.itemId, itemId)))
        .map((r) => r.m)
        .sort();
      if (JSON.stringify(before) === JSON.stringify(fits)) return null;
      await tx.delete(inventoryMasterFit).where(eq(inventoryMasterFit.itemId, itemId));
      if (fits.length) await tx.insert(inventoryMasterFit).values(fits.map((vehicleModelId) => ({ itemId, vehicleModelId })));
      return { modelIds: fits };
    },
  });
}

/** Next CV-<category prefix>-NNN number (CV-FIL-004; CV-PRT-001 without a category). */
async function nextMasterNumber(categoryId: string | null) {
  const [cat] = categoryId ? await db.select({ name: partCategoryMaster.name }).from(partCategoryMaster).where(eq(partCategoryMaster.id, categoryId)) : [];
  const prefix = `CV-${partNumberPrefix(cat?.name)}`;
  const rows = await db
    .select({ n: inventoryMaster.partNumber })
    .from(inventoryMaster)
    .where(sql`${inventoryMaster.partNumber} ilike ${`${prefix}-%`}`);
  return suggestPartNumber(prefix, rows.map((r) => r.n));
}

/**
 * Delete an item no garage holds. `force`: Super Admin deletes it anyway; garages keep their
 * imported parts, which lose the link (part.inventory_master_id is ON DELETE SET NULL).
 */
export async function deleteInventoryItem(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: inventoryMaster,
    entityType: "inventory_master",
    noun: "item",
    id,
    label: (r) => `${String(r.name)} (${String(r.partNumber)})`,
    inUse: async (tx) => {
      // tenant-scope: console in-use check across every garage's catalogue.
      const n = await countOf(tx, sql`select count(distinct ${part.garageId}) as n from ${part} where ${part.inventoryMasterId} = ${id} and ${part.deletedAt} is null`);
      return n ? `${plural(n, "garage")} imported it. Set it to Inactive instead.` : null;
    },
  });
}
