import "server-only";
import { and, asc, count, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../../server/db";
import { inventoryMaster, partBrandMaster, partCategoryMaster, vehicleMake, vehicleModel } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";
import { offsetOf, type ListParams } from "../../../lib/list-params";
import { INVENTORY_TYPES } from "./schemas";
import { likePattern, uuidOrUndefined } from "./server";

export const INVENTORY_SORT = ["number", "name", "category", "brand", "mrp", "garages"] as const;

// Garages holding a live copy of the item. Outer column fully qualified (see vehicle-queries.ts).
const garagesUsing = sql<number>`(select count(distinct p.garage_id)::int from part p where p.inventory_master_id = "inventory_master"."id" and p.deleted_at is null)`;
const fitModelIds = sql<string[]>`coalesce((select array_agg(f.vehicle_model_id::text) from inventory_master_fit f where f.item_id = "inventory_master"."id"), '{}')`;

export type InventoryItemRow = {
  id: string;
  partNumber: string;
  name: string;
  type: (typeof INVENTORY_TYPES)[number];
  categoryId: string | null;
  category: string | null;
  brandId: string | null;
  brand: string | null;
  unit: string;
  hsnCode: string | null;
  taxRate: number;
  mrp: number | null;
  sellingPrice: number | null;
  isUniversal: boolean;
  isActive: boolean;
  description: string | null;
  modelIds: string[];
  garages: number;
};

export type InventoryFilters = { category?: string; type?: string; status?: string };

export async function inventoryMasterStats() {
  await requirePlatform("parts_master");
  const [[items], [garages]] = await Promise.all([
    db.select({ n: count(), active: sql<number>`(count(*) filter (where ${inventoryMaster.isActive}))::int` }).from(inventoryMaster),
    // tenant-scope: console count of garages that imported any Inventory Master item.
    db.execute<{ n: number }>(sql`select count(distinct garage_id)::int as n from part where inventory_master_id is not null and deleted_at is null`).then((r) => r.rows),
  ]);
  return { items: items!.n, active: items!.active, garages: Number(garages?.n ?? 0) };
}

export async function listInventoryItems(params: ListParams, filters: InventoryFilters = {}): Promise<{ rows: InventoryItemRow[]; total: number }> {
  await requirePlatform("parts_master");
  const q = params.q?.trim();
  const category = uuidOrUndefined(filters.category);
  const type = (INVENTORY_TYPES as readonly string[]).includes(filters.type ?? "") ? (filters.type as InventoryItemRow["type"]) : undefined;
  const where = and(
    q
      ? or(ilike(inventoryMaster.partNumber, likePattern(q)), ilike(inventoryMaster.name, likePattern(q)), ilike(partBrandMaster.name, likePattern(q)), ilike(inventoryMaster.hsnCode, likePattern(q)))
      : undefined,
    category ? eq(inventoryMaster.categoryId, category) : undefined,
    type ? eq(inventoryMaster.type, type) : undefined,
    filters.status === "active" ? eq(inventoryMaster.isActive, true) : filters.status === "inactive" ? eq(inventoryMaster.isActive, false) : undefined,
  );
  const sortCol =
    {
      number: inventoryMaster.partNumber,
      name: inventoryMaster.name,
      category: partCategoryMaster.name,
      brand: partBrandMaster.name,
      mrp: inventoryMaster.mrp,
      garages: garagesUsing,
    }[params.sort?.field ?? "name"] ?? inventoryMaster.name;
  const order = params.sort?.dir === "desc" ? sql`${sortCol} desc nulls last` : sql`${sortCol} asc nulls last`;
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        id: inventoryMaster.id,
        partNumber: inventoryMaster.partNumber,
        name: inventoryMaster.name,
        type: inventoryMaster.type,
        categoryId: inventoryMaster.categoryId,
        category: partCategoryMaster.name,
        brandId: inventoryMaster.brandId,
        brand: partBrandMaster.name,
        unit: inventoryMaster.unit,
        hsnCode: inventoryMaster.hsnCode,
        taxRate: inventoryMaster.taxRate,
        mrp: inventoryMaster.mrp,
        sellingPrice: inventoryMaster.sellingPrice,
        isUniversal: inventoryMaster.isUniversal,
        isActive: inventoryMaster.isActive,
        description: inventoryMaster.description,
        modelIds: fitModelIds,
        garages: garagesUsing,
      })
      .from(inventoryMaster)
      .leftJoin(partCategoryMaster, eq(partCategoryMaster.id, inventoryMaster.categoryId))
      .leftJoin(partBrandMaster, eq(partBrandMaster.id, inventoryMaster.brandId))
      .where(where)
      .orderBy(order, asc(inventoryMaster.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db
      .select({ n: count() })
      .from(inventoryMaster)
      .leftJoin(partBrandMaster, eq(partBrandMaster.id, inventoryMaster.brandId))
      .where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export type InventoryFormOptions = {
  categories: { id: string; name: string; hsnCode: string | null; taxRate: number | null }[];
  brands: { id: string; name: string }[];
  models: { id: string; label: string }[];
};

export async function inventoryFormOptions(): Promise<InventoryFormOptions> {
  await requirePlatform("parts_master");
  const [categories, brands, models] = await Promise.all([
    db
      .select({ id: partCategoryMaster.id, name: partCategoryMaster.name, hsnCode: partCategoryMaster.hsnCode, taxRate: partCategoryMaster.defaultTaxRate })
      .from(partCategoryMaster)
      .orderBy(asc(partCategoryMaster.name)),
    db.select({ id: partBrandMaster.id, name: partBrandMaster.name }).from(partBrandMaster).orderBy(asc(partBrandMaster.name)),
    db
      .select({ id: vehicleModel.id, label: sql<string>`${vehicleMake.name} || ' ' || ${vehicleModel.name}` })
      .from(vehicleModel)
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
      .orderBy(asc(vehicleMake.name), asc(vehicleModel.name)),
  ]);
  return { categories, brands, models };
}
