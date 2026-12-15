"use server";

import { sql } from "drizzle-orm";
import { inventoryMaster, part } from "@bms-carvolf/database/schema";
import { db } from "../../../server/db";
import { assertPlatform } from "../../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { countOf, deleteMaster, plural, refused, saveMaster } from "./server";
import { inventorySpec } from "./master-specs";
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
  const spec = await db.transaction((tx) => inventorySpec(tx, id, parsed.data));
  return saveMaster(ctx, spec);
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
