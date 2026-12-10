"use server";

import { and, asc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../server/db";
import { inventoryMaster, part, partBrandMaster, partCategoryMaster } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { logActivity } from "../../../server/audit";
import { copyMasterItems, type MasterCopyResult } from "../../../server/inventory/master-import";
import { assertCan, ForbiddenError } from "../../../server/auth/session";
import type { ActionResult } from "../../../lib/action";

/*
 * Import from the CarVolf Inventory Master: the garage copies active items into its own
 * catalogue (see server/inventory/master-import.ts). The copy is the garage's from then on:
 * its own prices, stock and rack; later master edits don't change it.
 */

const LIMIT = 50;
const IMPORT_MAX = 100;

export type MasterItemOption = {
  id: string;
  partNumber: string;
  name: string;
  category: string | null;
  brand: string | null;
  unit: string;
  taxRate: number;
  mrp: number | null;
  sellingPrice: number | null;
  isUniversal: boolean;
  /** "imported": already in this garage's catalogue; "number_taken": a garage part uses this part number. */
  state: "available" | "imported" | "number_taken";
};

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Active Inventory Master items matching `q`, marked with whether this garage can import them. */
export async function searchInventoryMaster(q: string): Promise<ActionResult<{ items: MasterItemOption[]; more: boolean; importable: number }>> {
  let ctx;
  try {
    ctx = await assertCan("inventory", "create");
  } catch (err) {
    return forbidden(err);
  }
  const term = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const rows = await db
    .select({
      id: inventoryMaster.id,
      partNumber: inventoryMaster.partNumber,
      name: inventoryMaster.name,
      category: partCategoryMaster.name,
      brand: partBrandMaster.name,
      unit: inventoryMaster.unit,
      taxRate: inventoryMaster.taxRate,
      mrp: inventoryMaster.mrp,
      sellingPrice: inventoryMaster.sellingPrice,
      isUniversal: inventoryMaster.isUniversal,
    })
    .from(inventoryMaster)
    .leftJoin(partCategoryMaster, eq(partCategoryMaster.id, inventoryMaster.categoryId))
    .leftJoin(partBrandMaster, eq(partBrandMaster.id, inventoryMaster.brandId))
    .where(
      and(
        eq(inventoryMaster.isActive, true),
        term
          ? or(
              ilike(inventoryMaster.partNumber, likePattern(term)),
              ilike(inventoryMaster.name, likePattern(term)),
              ilike(partBrandMaster.name, likePattern(term)),
              ilike(partCategoryMaster.name, likePattern(term)),
            )
          : undefined,
      ),
    )
    .orderBy(asc(inventoryMaster.name))
    .limit(LIMIT + 1);
  const page = rows.slice(0, LIMIT);
  const [linked, numbers] = page.length
    ? await Promise.all([
        db
          .select({ id: part.inventoryMasterId })
          .from(part)
          .where(liveInGarage(part, ctx.garage.id, isNotNull(part.inventoryMasterId), inArray(part.inventoryMasterId, page.map((r) => r.id)))),
        db
          .select({ n: sql<string>`upper(${part.partNumber})` })
          .from(part)
          .where(liveInGarage(part, ctx.garage.id, inArray(sql`upper(${part.partNumber})`, page.map((r) => r.partNumber.toUpperCase())))),
      ])
    : [[], []];
  const imported = new Set(linked.map((r) => r.id));
  const taken = new Set(numbers.map((r) => r.n));
  // Everything Import All would add: active, not yet in this catalogue, part number free.
  const [{ n: importable } = { n: 0 }] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(inventoryMaster)
    .where(
      and(
        eq(inventoryMaster.isActive, true),
        sql`not exists (select 1 from ${part} p where p.garage_id = ${ctx.garage.id} and p.deleted_at is null and (p.inventory_master_id = "inventory_master"."id" or upper(p.part_number) = upper("inventory_master"."part_number")))`,
      ),
    );
  return {
    ok: true,
    data: {
      items: page.map((r) => ({
        ...r,
        state: imported.has(r.id) ? "imported" : taken.has(r.partNumber.toUpperCase()) ? "number_taken" : "available",
      })),
      more: rows.length > LIMIT,
      importable,
    },
  };
}

const idsSchema = z.array(z.uuid()).min(1, "Pick at least one item.").max(IMPORT_MAX, `Import up to ${IMPORT_MAX} items at a time.`);

type ImportSummary = { added: number; skipped: number; unpriced: number };

function summary(r: MasterCopyResult): ActionResult<ImportSummary> {
  const data = { added: r.added.length, skipped: r.skipped, unpriced: r.unpriced };
  if (!data.added) return { ok: false, message: "Nothing imported: these items are already in your catalogue or no longer offered." };
  const parts = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "part" : "parts"}`;
  const notes = [
    data.skipped ? `${data.skipped.toLocaleString("en-IN")} skipped (already in your catalogue).` : "",
    data.unpriced ? `Set a selling price for ${parts(data.unpriced)} imported at ₹0.` : "",
  ].filter(Boolean);
  return { ok: true, data, message: [`Imported ${parts(data.added)}.`, ...notes].join(" ") };
}

/**
 * Copy the picked items into this garage's catalogue. Items already imported, inactive, or whose
 * part number the garage already uses are skipped and counted.
 */
export async function importInventoryItems(ids: string[]): Promise<ActionResult<ImportSummary>> {
  let ctx;
  try {
    ctx = await assertCan("inventory", "create");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Pick at least one item." };
  const wanted = [...new Set(parsed.data)];

  const result = await db.transaction(async (tx) => {
    const r = await copyMasterItems(tx, ctx.garage.id, wanted);
    for (const p of r.added) {
      await logActivity(tx, ctx, { action: "create", entityType: "part", entityId: p.partId, summary: `Imported part ${p.name} (${p.partNumber}) from the CarVolf Inventory Master` });
    }
    return r;
  });
  return summary(result);
}

/** Copy every active Inventory Master item this garage doesn't have yet. One activity entry. */
export async function importAllInventoryItems(): Promise<ActionResult<ImportSummary>> {
  let ctx;
  try {
    ctx = await assertCan("inventory", "create");
  } catch (err) {
    return forbidden(err);
  }
  const result = await db.transaction(async (tx) => {
    const r = await copyMasterItems(tx, ctx.garage.id, null);
    if (r.added.length) {
      await logActivity(tx, ctx, {
        action: "create",
        entityType: "part",
        summary: `Imported ${r.added.length.toLocaleString("en-IN")} parts from the CarVolf Inventory Master`,
        after: { partNumbers: r.added.map((p) => p.partNumber) },
      });
    }
    return r;
  });
  // Import All skips what the garage already has, so that isn't worth a note here.
  return summary({ ...result, skipped: 0 });
}
