import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { inventoryMaster, inventoryMasterFit, part, partBrandMaster, partCategoryMaster, partCompatibility } from "@bms-carvolf/database/schema";
import { liveInGarage } from "@bms-carvolf/database/scope";
import type { Tx } from "@/server/db/types";

/*
 * Copy CarVolf Inventory Master items into a garage's Parts Catalogue. The copy is the garage's
 * from then on (part.inventory_master_id keeps the link): its own prices, stock and rack, and
 * later master edits don't change it. Used by Import from CarVolf, Import All, and new garages.
 */

export type MasterCopyResult = {
  added: { partId: string; name: string; partNumber: string }[];
  /** Asked for but not copied: inactive, already in the catalogue, or the part number is taken. */
  skipped: number;
  /** Copied at ₹0 because the master has no price; the garage sets it. */
  unpriced: number;
};

/**
 * Copy active master items into the garage, `ids` or (when null) every active item. Skips items
 * already imported and items whose part number the garage already uses. Callers log the change.
 */
export async function copyMasterItems(tx: Tx, garageId: string, ids: string[] | null): Promise<MasterCopyResult> {
  // One copy per garage at a time, so two people importing the same item can't both add it.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`inventory-import:${garageId}`}))`);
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
    .where(and(eq(inventoryMaster.isActive, true), ids ? inArray(inventoryMaster.id, ids) : undefined));
  const asked = ids?.length ?? items.length;
  if (!items.length) return { added: [], skipped: asked, unpriced: 0 };

  // Sequential: tx is one connection.
  const linked = await tx.select({ id: part.inventoryMasterId }).from(part).where(liveInGarage(part, garageId, sql`${part.inventoryMasterId} is not null`));
  const numbers = await tx.select({ n: sql<string>`upper(${part.partNumber})` }).from(part).where(liveInGarage(part, garageId));
  const imported = new Set(linked.map((r) => r.id));
  const taken = new Set(numbers.map((r) => r.n));
  const fresh = items.filter((i) => !imported.has(i.id) && !taken.has(i.partNumber.toUpperCase()));
  if (!fresh.length) return { added: [], skipped: asked, unpriced: 0 };

  // Batches of 500 rows keep each insert well under Postgres's 65,535-parameter limit.
  const created: { id: string; masterId: string | null }[] = [];
  for (let at = 0; at < fresh.length; at += 500) {
    const rows = await tx
      .insert(part)
      .values(
        fresh.slice(at, at + 500).map((i) => ({
        garageId,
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
    created.push(...rows);
  }
  const partOf = new Map(created.map((c) => [c.masterId, c.id]));
  const fits = await tx.select().from(inventoryMasterFit).where(inArray(inventoryMasterFit.itemId, fresh.map((i) => i.id)));
  const compat = fits.flatMap((f) => (partOf.has(f.itemId) ? [{ partId: partOf.get(f.itemId)!, vehicleModelId: f.vehicleModelId }] : []));
  for (let at = 0; at < compat.length; at += 2000) await tx.insert(partCompatibility).values(compat.slice(at, at + 2000)).onConflictDoNothing();

  return {
    added: fresh.map((i) => ({ partId: partOf.get(i.id)!, name: i.name, partNumber: i.partNumber.toUpperCase() })),
    skipped: asked - fresh.length,
    unpriced: fresh.filter((i) => i.sellingPrice == null && i.mrp == null).length,
  };
}
