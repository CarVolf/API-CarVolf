"use server";

import { and, asc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { inventoryMaster, inventoryMasterFit, part, partBrandMaster, partCategoryMaster, partCompatibility } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError } from "@/server/auth/session";
import type { ActionResult } from "@/lib/action";

/*
 * Import from the CarVolf Inventory Master: the garage copies active items into its own
 * catalogue (part.inventory_master_id keeps the link). The copy is the garage's from then on:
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
export async function searchInventoryMaster(q: string): Promise<ActionResult<{ items: MasterItemOption[]; more: boolean }>> {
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
  return {
    ok: true,
    data: {
      items: page.map((r) => ({
        ...r,
        state: imported.has(r.id) ? "imported" : taken.has(r.partNumber.toUpperCase()) ? "number_taken" : "available",
      })),
      more: rows.length > LIMIT,
    },
  };
}

const idsSchema = z.array(z.uuid()).min(1, "Pick at least one item.").max(IMPORT_MAX, `Import up to ${IMPORT_MAX} items at a time.`);

/**
 * Copy the picked items into this garage's catalogue. Items already imported, inactive, or whose
 * part number the garage already uses are skipped and counted.
 */
export async function importInventoryItems(ids: string[]): Promise<ActionResult<{ added: number; skipped: number; unpriced: number }>> {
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
    // One import per garage at a time, so two people importing the same item can't both add it.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`inventory-import:${ctx.garage.id}`}))`);
    const items = await tx
      .select({
        id: inventoryMaster.id,
        partNumber: inventoryMaster.partNumber,
        name: inventoryMaster.name,
        type: inventoryMaster.type,
        categoryId: inventoryMaster.categoryId,
        category: partCategoryMaster.name,
        brandId: inventoryMaster.brandId,
        brand: partBrandMaster.name,
        description: inventoryMaster.description,
        unit: inventoryMaster.unit,
        hsnCode: inventoryMaster.hsnCode,
        taxRate: inventoryMaster.taxRate,
        mrp: inventoryMaster.mrp,
        sellingPrice: inventoryMaster.sellingPrice,
        isUniversal: inventoryMaster.isUniversal,
      })
      .from(inventoryMaster)
      .leftJoin(partCategoryMaster, eq(partCategoryMaster.id, inventoryMaster.categoryId))
      .leftJoin(partBrandMaster, eq(partBrandMaster.id, inventoryMaster.brandId))
      .where(and(inArray(inventoryMaster.id, wanted), eq(inventoryMaster.isActive, true)));
    if (!items.length) return { added: 0, skipped: wanted.length, unpriced: 0 };

    const [linked, numbers, fits] = await Promise.all([
      tx
        .select({ id: part.inventoryMasterId })
        .from(part)
        .where(liveInGarage(part, ctx.garage.id, inArray(part.inventoryMasterId, items.map((i) => i.id)))),
      tx
        .select({ n: sql<string>`upper(${part.partNumber})` })
        .from(part)
        .where(liveInGarage(part, ctx.garage.id, inArray(sql`upper(${part.partNumber})`, items.map((i) => i.partNumber.toUpperCase())))),
      tx.select().from(inventoryMasterFit).where(inArray(inventoryMasterFit.itemId, items.map((i) => i.id))),
    ]);
    const imported = new Set(linked.map((r) => r.id));
    const taken = new Set(numbers.map((r) => r.n));
    const fresh = items.filter((i) => !imported.has(i.id) && !taken.has(i.partNumber.toUpperCase()));
    if (!fresh.length) return { added: 0, skipped: wanted.length, unpriced: 0 };

    const created = await tx
      .insert(part)
      .values(
        fresh.map((i) => ({
          garageId: ctx.garage.id,
          inventoryMasterId: i.id,
          partNumber: i.partNumber.toUpperCase(),
          name: i.name,
          type: i.type,
          categoryId: i.categoryId,
          category: i.category,
          brandId: i.brandId,
          brand: i.brand,
          description: i.description,
          unit: i.unit,
          hsnCode: i.hsnCode,
          taxRate: i.taxRate,
          mrp: i.mrp,
          // Suggested price, else MRP; ₹0 when the master has neither (the garage sets it).
          sellingPrice: i.sellingPrice ?? i.mrp ?? 0,
          isUniversal: i.isUniversal,
        })),
      )
      .returning({ id: part.id, masterId: part.inventoryMasterId });
    const partOf = new Map(created.map((c) => [c.masterId, c.id]));
    const compat = fits.flatMap((f) => (partOf.has(f.itemId) ? [{ partId: partOf.get(f.itemId)!, vehicleModelId: f.vehicleModelId }] : []));
    if (compat.length) await tx.insert(partCompatibility).values(compat).onConflictDoNothing();

    for (const i of fresh) {
      await logActivity(tx, ctx, {
        action: "create",
        entityType: "part",
        entityId: partOf.get(i.id),
        summary: `Imported part ${i.name} (${i.partNumber.toUpperCase()}) from the CarVolf Inventory Master`,
      });
    }
    return { added: fresh.length, skipped: wanted.length - fresh.length, unpriced: fresh.filter((i) => i.sellingPrice == null && i.mrp == null).length };
  });

  if (!result.added) return { ok: false, message: "Nothing imported: these items are already in your catalogue or no longer offered." };
  const parts = (n: number) => `${n.toLocaleString("en-IN")} ${n === 1 ? "part" : "parts"}`;
  const notes = [
    result.skipped ? `${result.skipped.toLocaleString("en-IN")} skipped (already in your catalogue).` : "",
    result.unpriced ? `Set a selling price for ${parts(result.unpriced)} imported at ₹0.` : "",
  ].filter(Boolean);
  return { ok: true, data: result, message: [`Imported ${parts(result.added)}.`, ...notes].join(" ") };
}
