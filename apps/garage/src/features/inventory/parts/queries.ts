import "server-only";
import { and, asc, count, desc, eq, exists, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import {
  branch,
  part,
  garagePartBrand,
  garagePartCategory,
  partBrandMaster,
  partCategoryMaster,
  partCompatibility,
  purchaseOrder,
  purchaseOrderLine,
  stockLevel,
  stockMovement,
  user,
  vehicleMake,
  vehicleModel,
  workOrder,
  workOrderLine,
} from "@bms-carvolf/database/schema";
import { inGarage, liveInGarage } from "@bms-carvolf/database/scope";
import { requireModule } from "@/server/auth/session";
import { offsetOf, type ListParams } from "@/lib/list-params";
import { getVehicleMaster } from "@/features/master/vehicle-master";
import { availableOf, withRunningBalance } from "./stock-helpers";
import type { StockReasonKey } from "./schemas";

export const PART_SORT = ["name", "number", "price", "available"] as const;
export const STOCK_FILTERS = ["in_stock", "low_stock", "out_of_stock"] as const;

export type PartFilters = { category?: string; brand?: string; make?: string; model?: string; stock?: string };

export type PartRow = {
  id: string;
  name: string;
  partNumber: string;
  category: string | null;
  brand: string | null;
  unit: string;
  sellingPrice: number;
  purchasePrice: number | null;
  hsnCode: string | null;
  taxRate: number;
  onHand: string;
  reserved: string;
  available: string;
  reorderLevel: string | null;
  isUniversal: boolean;
  models: string[];
};

const uuid = z.uuid();
const validId = (v: string | undefined) => (v && uuid.safeParse(v).success ? v : undefined);

// Stock in the active branch; a part with no stock_level row has none.
const onHandSql = sql<string>`coalesce(${stockLevel.onHand}, 0)`;
const reservedSql = sql<string>`coalesce(${stockLevel.reserved}, 0)`;
const availableSql = sql<string>`coalesce(${stockLevel.onHand} - ${stockLevel.reserved}, 0)`;
const reorderSql = sql`coalesce(${part.reorderLevel}, 0)`;

/** Shared by the list and the CSV export so both show the same parts. */
function partWhere(garageId: string, q: string | undefined, f: PartFilters): SQL {
  const search = q
    ? or(ilike(part.name, `%${q}%`), ilike(part.partNumber, `%${q}%`), ilike(part.brand, `%${q}%`))
    : undefined;
  const model = validId(f.model);
  const make = validId(f.make);
  const fits = model
    ? or(
        eq(part.isUniversal, true),
        exists(
          db
            .select({ one: sql`1` })
            .from(partCompatibility)
            .where(and(eq(partCompatibility.partId, part.id), eq(partCompatibility.vehicleModelId, model))),
        ),
      )
    : make
      ? or(
          eq(part.isUniversal, true),
          exists(
            db
              .select({ one: sql`1` })
              .from(partCompatibility)
              .innerJoin(vehicleModel, eq(vehicleModel.id, partCompatibility.vehicleModelId))
              .where(and(eq(partCompatibility.partId, part.id), eq(vehicleModel.makeId, make))),
          ),
        )
      : undefined;
  const stock =
    f.stock === "out_of_stock"
      ? sql`${availableSql} <= 0`
      : f.stock === "low_stock"
        ? sql`${availableSql} > 0 and ${availableSql} <= ${reorderSql}`
        : f.stock === "in_stock"
          ? sql`${availableSql} > 0 and ${availableSql} > ${reorderSql}`
          : undefined;
  return liveInGarage(
    part,
    garageId,
    search,
    f.category ? eq(part.category, f.category) : undefined,
    f.brand ? eq(part.brand, f.brand) : undefined,
    fits,
    stock,
  );
}

async function modelsFor(partIds: string[]) {
  const map = new Map<string, string[]>();
  if (partIds.length === 0) return map;
  const rows = await db
    .select({ partId: partCompatibility.partId, model: vehicleModel.name })
    .from(partCompatibility)
    .innerJoin(vehicleModel, eq(vehicleModel.id, partCompatibility.vehicleModelId))
    .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
    .where(inArray(partCompatibility.partId, partIds))
    .orderBy(asc(vehicleMake.name), asc(vehicleModel.name));
  for (const r of rows) map.set(r.partId, [...(map.get(r.partId) ?? []), r.model]);
  return map;
}

function selectParts(garageId: string, branchId: string, where: SQL) {
  return db
    .select({
      id: part.id,
      name: part.name,
      partNumber: part.partNumber,
      category: part.category,
      brand: part.brand,
      unit: part.unit,
      sellingPrice: part.sellingPrice,
      purchasePrice: part.purchasePrice,
      hsnCode: part.hsnCode,
      taxRate: part.taxRate,
      onHand: onHandSql,
      reserved: reservedSql,
      reorderLevel: part.reorderLevel,
      isUniversal: part.isUniversal,
    })
    .from(part)
    .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, branchId), eq(stockLevel.garageId, garageId)))
    .where(where);
}

export async function listParts(params: ListParams, filters: PartFilters = {}) {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  const where = partWhere(g, params.q?.trim(), filters);
  const sortCol =
    { name: part.name, number: part.partNumber, price: part.sellingPrice, available: availableSql }[params.sort?.field ?? "name"] ?? part.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);

  const [rows, [{ total }]] = await Promise.all([
    selectParts(g, ctx.branch.id, where).orderBy(order, asc(part.id)).limit(params.size).offset(offsetOf(params)),
    db
      .select({ total: count() })
      .from(part)
      .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, ctx.branch.id), eq(stockLevel.garageId, g)))
      .where(where),
  ]);
  const models = await modelsFor(rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({ ...r, available: availableOf(r.onHand, r.reserved), models: models.get(r.id) ?? [] })) as PartRow[],
    total,
  };
}

/**
 * Ids of every part matching the list's search and filters, for "select all" bulk actions, at most
 * `limit` (the caller refuses more). The caller has already checked the right it needs.
 */
export async function matchingPartIds(garageId: string, branchId: string, q: string | undefined, filters: PartFilters, limit: number): Promise<string[]> {
  const rows = await db
    .select({ id: part.id })
    .from(part)
    .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, branchId), eq(stockLevel.garageId, garageId)))
    .where(partWhere(garageId, q?.trim(), filters))
    .orderBy(asc(part.id))
    .limit(limit);
  return rows.map((r) => r.id);
}

/** Every matching part (no paging) for CSV. The caller has already checked the export right. */
export async function partsForExport(garageId: string, branchId: string, q: string | undefined, filters: PartFilters) {
  const rows = await selectParts(garageId, branchId, partWhere(garageId, q?.trim(), filters)).orderBy(asc(part.name), asc(part.id)).limit(10_000);
  const models = await modelsFor(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, available: availableOf(r.onHand, r.reserved), models: models.get(r.id) ?? [] })) as PartRow[];
}

/** Options for the catalogue filters: only categories and brands in use. */
export async function partFilterOptions() {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  const [categories, brands, vehicles] = await Promise.all([
    db
      .selectDistinct({ name: part.category })
      .from(part)
      .where(liveInGarage(part, g, isNotNull(part.category)))
      .orderBy(asc(part.category)),
    db
      .selectDistinct({ name: part.brand })
      .from(part)
      .where(liveInGarage(part, g, isNotNull(part.brand)))
      .orderBy(asc(part.brand)),
    getVehicleMaster(),
  ]);
  return {
    categories: categories.map((c) => c.name!),
    brands: brands.map((b) => b.name!),
    makes: vehicles.makes,
    models: vehicles.models.map((m) => ({ id: m.id, makeId: m.makeId, name: m.name })),
  };
}

export type PartFormOptions = {
  categories: { id: string; name: string; hsnCode: string | null; taxRate: number | null }[];
  brands: { id: string; name: string }[];
  models: { id: string; label: string }[];
};

/** The shared CarVolf lists plus the garage's own (Settings → Parts Master), merged by name. */
export async function partFormOptions(): Promise<PartFormOptions> {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  const [sharedCategories, ownCategories, sharedBrands, ownBrands, vehicles] = await Promise.all([
    db
      .select({ id: partCategoryMaster.id, name: partCategoryMaster.name, hsnCode: partCategoryMaster.hsnCode, taxRate: partCategoryMaster.defaultTaxRate })
      .from(partCategoryMaster),
    db
      .select({ id: garagePartCategory.id, name: garagePartCategory.name, hsnCode: garagePartCategory.hsnCode, taxRate: garagePartCategory.defaultTaxRate })
      .from(garagePartCategory)
      .where(inGarage(garagePartCategory, g)),
    db.select({ id: partBrandMaster.id, name: partBrandMaster.name }).from(partBrandMaster),
    db.select({ id: garagePartBrand.id, name: garagePartBrand.name }).from(garagePartBrand).where(inGarage(garagePartBrand, g)),
    getVehicleMaster(),
  ]);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const categories = [...sharedCategories, ...ownCategories].sort(byName);
  const brands = [...sharedBrands, ...ownBrands].sort(byName);
  const makeName = new Map(vehicles.makes.map((m) => [m.id, m.name]));
  const models = vehicles.models
    .map((m) => ({ id: m.id, label: `${makeName.get(m.makeId) ?? ""} ${m.name}`.trim() }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { categories, brands, models };
}

export type AdjustablePart = { id: string; name: string; partNumber: string; category: string | null; unit: string; onHand: string; reserved: string };

/** Live parts with their level in the active branch, for the Adjust Stock picker. */
export async function adjustableParts(): Promise<AdjustablePart[]> {
  const ctx = await requireModule("inventory");
  return db
    .select({ id: part.id, name: part.name, partNumber: part.partNumber, category: part.category, unit: part.unit, onHand: onHandSql, reserved: reservedSql })
    .from(part)
    .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, ctx.branch.id), eq(stockLevel.garageId, ctx.garage.id)))
    .where(liveInGarage(part, ctx.garage.id))
    .orderBy(asc(part.name));
}

export type LedgerRow = {
  id: string;
  createdAt: Date;
  quantity: string;
  reason: StockReasonKey;
  note: string | null;
  unitCost: number | null;
  by: string | null;
  ref: { kind: "purchase_order"; id: string; label: string } | { kind: "work_order"; label: string } | { kind: "other"; label: string } | null;
  balance: string;
};

export async function getPart(id: string) {
  const ctx = await requireModule("inventory");
  const g = ctx.garage.id;
  if (!uuid.safeParse(id).success) return null;
  const [row] = await db
    .select({ part, categoryName: partCategoryMaster.name, brandName: partBrandMaster.name })
    .from(part)
    .leftJoin(partCategoryMaster, eq(partCategoryMaster.id, part.categoryId))
    .leftJoin(partBrandMaster, eq(partBrandMaster.id, part.brandId))
    .where(and(eq(part.id, id), eq(part.garageId, g)));
  if (!row) return null;

  const [models, levels, ledger] = await Promise.all([
    db
      .select({ id: vehicleModel.id, model: vehicleModel.name, make: vehicleMake.name })
      .from(partCompatibility)
      .innerJoin(vehicleModel, eq(vehicleModel.id, partCompatibility.vehicleModelId))
      .innerJoin(vehicleMake, eq(vehicleMake.id, vehicleModel.makeId))
      .where(eq(partCompatibility.partId, id))
      .orderBy(asc(vehicleMake.name), asc(vehicleModel.name)),
    db
      .select({
        branchId: branch.id,
        branchName: branch.name,
        onHand: stockLevel.onHand,
        reserved: stockLevel.reserved,
        rack: stockLevel.rack,
        shelf: stockLevel.shelf,
      })
      .from(stockLevel)
      .innerJoin(branch, eq(branch.id, stockLevel.branchId))
      .where(and(eq(stockLevel.partId, id), eq(stockLevel.garageId, g)))
      .orderBy(asc(branch.name)),
    // Full ledger for the active branch, oldest first, so the running balance starts at zero.
    db
      .select({
        id: stockMovement.id,
        createdAt: stockMovement.createdAt,
        quantity: stockMovement.quantity,
        reason: stockMovement.reason,
        note: stockMovement.note,
        unitCost: stockMovement.unitCost,
        refType: stockMovement.refType,
        by: user.name,
        poId: purchaseOrder.id,
        poNumber: purchaseOrder.number,
        woNumber: workOrder.number,
      })
      .from(stockMovement)
      .leftJoin(user, eq(user.id, stockMovement.createdBy))
      .leftJoin(purchaseOrderLine, and(eq(stockMovement.refType, "purchase_order_line"), eq(purchaseOrderLine.id, stockMovement.refId)))
      .leftJoin(purchaseOrder, and(eq(purchaseOrder.id, purchaseOrderLine.purchaseOrderId), eq(purchaseOrder.garageId, g)))
      .leftJoin(workOrderLine, and(eq(stockMovement.refType, "work_order_line"), eq(workOrderLine.id, stockMovement.refId)))
      .leftJoin(workOrder, and(eq(workOrder.id, workOrderLine.workOrderId), eq(workOrder.garageId, g)))
      .where(and(eq(stockMovement.garageId, g), eq(stockMovement.partId, id), eq(stockMovement.branchId, ctx.branch.id)))
      .orderBy(asc(stockMovement.createdAt), asc(stockMovement.id)),
  ]);

  const rows: LedgerRow[] = withRunningBalance(
    ledger.map((m) => ({
      id: m.id,
      createdAt: m.createdAt,
      quantity: m.quantity,
      reason: m.reason,
      note: m.note,
      unitCost: m.unitCost,
      by: m.by,
      ref: refOf(m),
    })),
  );

  return {
    ...row,
    models,
    levels: levels.map((l) => ({ ...l, available: availableOf(l.onHand, l.reserved) })),
    activeBranch: ctx.branch,
    ledger: rows,
  };
}

function refOf(m: { refType: string | null; poId: string | null; poNumber: string | null; woNumber: string | null }): LedgerRow["ref"] {
  if (m.refType === "purchase_order_line") return m.poId ? { kind: "purchase_order", id: m.poId, label: m.poNumber ?? "Purchase order" } : { kind: "other", label: "Purchase order" };
  if (m.refType === "work_order_line") return { kind: "work_order", label: m.woNumber ?? "Job card" };
  if (m.refType) return { kind: "other", label: m.refType.replace(/_/g, " ") };
  return null;
}

/** Part numbers already used with this prefix (for the suggestion). */
export async function partNumbersWithPrefix(garageId: string, prefix: string) {
  const rows = await db
    .select({ n: part.partNumber })
    .from(part)
    .where(and(eq(part.garageId, garageId), ilike(part.partNumber, `${prefix.replace(/[%_\\]/g, "\\$&")}-%`)));
  return rows.map((r) => r.n);
}
