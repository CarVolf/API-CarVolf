import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { garageService, garageServicePart, part, partCategoryMaster, serviceMasterPart } from "@/server/db/schema";
import type { GarageContext } from "@/server/auth/session";

export type ServicePartsRow = {
  id: string;
  name: string;
  category: string | null;
  /** Service Master part types for this service. */
  types: { id: string; typeName: string; categoryId: string; quantity: string }[];
  /** The garage's saved parts. */
  rows: { partId: string; quantity: string; masterPartId: string | null }[];
};
export type ServicePartOption = { id: string; name: string; partNumber: string; unit: string; categoryId: string | null; category: string | null };

/** Settings → Service Parts: every active service of the garage with its part types and chosen parts. */
export async function servicePartsSettings(ctx: Pick<GarageContext, "garage">): Promise<{ services: ServicePartsRow[]; parts: ServicePartOption[] }> {
  const g = ctx.garage.id;
  const [services, own, parts] = await Promise.all([
    db
      .select({ id: garageService.id, name: garageService.name, category: garageService.category, masterId: garageService.serviceMasterId })
      .from(garageService)
      .where(and(eq(garageService.garageId, g), eq(garageService.isActive, true)))
      .orderBy(asc(garageService.category), asc(garageService.name)),
    db
      .select({ serviceId: garageServicePart.garageServiceId, partId: garageServicePart.partId, quantity: garageServicePart.quantity, masterPartId: garageServicePart.masterPartId })
      .from(garageServicePart)
      .where(eq(garageServicePart.garageId, g))
      .orderBy(asc(garageServicePart.sortOrder)),
    db
      .select({ id: part.id, name: part.name, partNumber: part.partNumber, unit: part.unit, categoryId: part.categoryId, category: part.category })
      .from(part)
      .where(and(eq(part.garageId, g), isNull(part.deletedAt), eq(part.isActive, true)))
      .orderBy(asc(part.name)),
  ]);
  const masterIds = [...new Set(services.map((s) => s.masterId).filter((m): m is string => Boolean(m)))];
  const types = masterIds.length
    ? await db
        .select({ id: serviceMasterPart.id, masterId: serviceMasterPart.serviceId, categoryId: serviceMasterPart.partCategoryId, quantity: serviceMasterPart.quantity, typeName: partCategoryMaster.name })
        .from(serviceMasterPart)
        .innerJoin(partCategoryMaster, eq(partCategoryMaster.id, serviceMasterPart.partCategoryId))
        .where(inArray(serviceMasterPart.serviceId, masterIds))
        .orderBy(asc(serviceMasterPart.sortOrder))
    : [];
  return {
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      types: types.filter((t) => t.masterId === s.masterId).map(({ id, typeName, categoryId, quantity }) => ({ id, typeName, categoryId, quantity })),
      rows: own.filter((o) => o.serviceId === s.id).map(({ partId, quantity, masterPartId }) => ({ partId, quantity, masterPartId })),
    })),
    parts,
  };
}
