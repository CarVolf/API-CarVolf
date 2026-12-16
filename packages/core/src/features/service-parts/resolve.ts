import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { garageService, garageServicePart, part, partCategoryMaster, serviceMasterPart, stockLevel } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "../../server/db/types";
import { getInventorySettings } from "../settings/settings-store";
import { stockOption, type StockOption } from "../inventory/parts/stock-helpers";

/*
 * What parts go on a job card with a service, at one branch:
 *   1. the garage's own parts for the service (garage_service_part), exactly as set;
 *   2. for each Service Master part type the garage hasn't filled, a suggestion: a part of that
 *      type with stock at the branch first, else any part of that type (the line goes pending);
 *   3. types with no part of that type at all come back as `missing`, never silently dropped.
 */

export type ResolvedPart = {
  partId: string;
  name: string;
  partNumber: string;
  unit: string;
  quantity: string;
  /** Selling price in paise, before GST. */
  unitPrice: number;
  taxRate: number;
  /** "garage": the garage chose it; "suggested": picked for a Service Master part type. */
  source: "garage" | "suggested";
  typeName: string | null;
} & StockOption;
export type ServiceParts = { parts: ResolvedPart[]; missing: { typeName: string; quantity: string }[] };

export async function resolveServiceParts(conn: DbOrTx, garageId: string, branchId: string, garageServiceIds: string[]): Promise<Map<string, ServiceParts>> {
  const out = new Map<string, ServiceParts>();
  const ids = [...new Set(garageServiceIds)];
  if (ids.length === 0) return out;
  const services = await conn
    .select({ id: garageService.id, masterId: garageService.serviceMasterId })
    .from(garageService)
    .where(and(eq(garageService.garageId, garageId), inArray(garageService.id, ids)));
  if (services.length === 0) return out;

  const available = sql<string>`coalesce((${stockLevel.onHand} - ${stockLevel.reserved})::text, '0')`;
  const partCols = { partId: part.id, name: part.name, partNumber: part.partNumber, unit: part.unit, unitPrice: part.sellingPrice, taxRate: part.taxRate, available, isAvailable: part.isAvailable, categoryId: part.categoryId };
  const track = (await getInventorySettings(garageId, conn)).trackQuantity;
  const stock = (c: { available: string; isAvailable: boolean }) => stockOption(c.available, c.isAvailable, track);
  const masterIds = services.map((s) => s.masterId).filter((m): m is string => Boolean(m));

  const [own, types] = await Promise.all([
    conn
      .select({ serviceId: garageServicePart.garageServiceId, quantity: garageServicePart.quantity, masterPartId: garageServicePart.masterPartId, ...partCols })
      .from(garageServicePart)
      .innerJoin(part, and(eq(part.id, garageServicePart.partId), eq(part.garageId, garageId), isNull(part.deletedAt), eq(part.isActive, true)))
      .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, branchId), eq(stockLevel.garageId, garageId)))
      .where(and(eq(garageServicePart.garageId, garageId), inArray(garageServicePart.garageServiceId, services.map((s) => s.id))))
      .orderBy(asc(garageServicePart.sortOrder)),
    masterIds.length
      ? conn
          .select({ id: serviceMasterPart.id, masterId: serviceMasterPart.serviceId, categoryId: serviceMasterPart.partCategoryId, quantity: serviceMasterPart.quantity, typeName: partCategoryMaster.name })
          .from(serviceMasterPart)
          .innerJoin(partCategoryMaster, eq(partCategoryMaster.id, serviceMasterPart.partCategoryId))
          .where(inArray(serviceMasterPart.serviceId, masterIds))
          .orderBy(asc(serviceMasterPart.sortOrder))
      : Promise.resolve([]),
  ]);

  const categoryIds = [...new Set(types.map((t) => t.categoryId))];
  const candidates = categoryIds.length
    ? await conn
        .select(partCols)
        .from(part)
        .leftJoin(stockLevel, and(eq(stockLevel.partId, part.id), eq(stockLevel.branchId, branchId), eq(stockLevel.garageId, garageId)))
        .where(and(eq(part.garageId, garageId), isNull(part.deletedAt), eq(part.isActive, true), inArray(part.categoryId, categoryIds)))
        .orderBy(asc(part.name))
    : [];

  for (const s of services) {
    const mine = own.filter((o) => o.serviceId === s.id);
    const parts: ResolvedPart[] = mine.map((o) => ({ partId: o.partId, name: o.name, partNumber: o.partNumber, unit: o.unit, quantity: o.quantity, unitPrice: o.unitPrice, taxRate: o.taxRate, ...stock(o), source: "garage", typeName: types.find((t) => t.id === o.masterPartId)?.typeName ?? null }));
    // A type is covered by the garage's row for it, or by any of its chosen parts of that type.
    const filled = new Set(mine.map((o) => o.masterPartId).filter(Boolean));
    const ownCategories = new Set(mine.map((o) => o.categoryId).filter(Boolean));
    const missing: ServiceParts["missing"] = [];
    for (const t of types.filter((t) => t.masterId === s.masterId && !filled.has(t.id) && !ownCategories.has(t.categoryId))) {
      const ofType = candidates.filter((c) => c.categoryId === t.categoryId && !parts.some((p) => p.partId === c.partId));
      const pick = ofType.find((c) => stock(c).inStock) ?? ofType[0];
      if (!pick) {
        missing.push({ typeName: t.typeName, quantity: t.quantity });
        continue;
      }
      parts.push({ partId: pick.partId, name: pick.name, partNumber: pick.partNumber, unit: pick.unit, quantity: t.quantity, unitPrice: pick.unitPrice, taxRate: pick.taxRate, ...stock(pick), source: "suggested", typeName: t.typeName });
    }
    out.set(s.id, { parts, missing });
  }
  return out;
}
