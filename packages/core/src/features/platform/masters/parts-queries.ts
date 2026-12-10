import "server-only";
import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../../server/db";
import { partBrandMaster, partCategoryMaster } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";
import { offsetOf, type ListParams } from "../../../lib/list-params";
import { likePattern } from "./server";

export const PART_CATEGORY_SORT = ["name", "hsn", "rate", "parts"] as const;
export const PART_BRAND_SORT = ["name", "parts"] as const;

// Parts in any garage linked to the shared entry (archived parts included: deleting would unlink them).
// Outer columns fully qualified (see vehicle-queries.ts).
const partsInCategory = sql<number>`(select count(*)::int from part p where p.category_id = "part_category_master"."id")`;
const partsOfBrand = sql<number>`(select count(*)::int from part p where p.brand_id = "part_brand_master"."id")`;

export type PartCategoryRow = { id: string; name: string; hsnCode: string | null; defaultTaxRate: number | null; parts: number };
export type PartBrandRow = { id: string; name: string; isOem: boolean; parts: number };

export async function partsMasterStats() {
  await requirePlatform("parts_master");
  const [[c], [b]] = await Promise.all([
    db.select({ n: count() }).from(partCategoryMaster),
    db.select({ n: count(), oem: sql<number>`(count(*) filter (where ${partBrandMaster.isOem}))::int` }).from(partBrandMaster),
  ]);
  return { categories: c!.n, brands: b!.n, oem: b!.oem };
}

export async function listPartCategories(params: ListParams): Promise<{ rows: PartCategoryRow[]; total: number }> {
  await requirePlatform("parts_master");
  const q = params.q?.trim();
  const where = q ? or(ilike(partCategoryMaster.name, likePattern(q)), ilike(partCategoryMaster.hsnCode, likePattern(q))) : undefined;
  const sortCol =
    { name: partCategoryMaster.name, hsn: partCategoryMaster.hsnCode, rate: partCategoryMaster.defaultTaxRate, parts: partsInCategory }[params.sort?.field ?? "name"] ??
    partCategoryMaster.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({ id: partCategoryMaster.id, name: partCategoryMaster.name, hsnCode: partCategoryMaster.hsnCode, defaultTaxRate: partCategoryMaster.defaultTaxRate, parts: partsInCategory })
      .from(partCategoryMaster)
      .where(where)
      .orderBy(order, asc(partCategoryMaster.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(partCategoryMaster).where(where),
  ]);
  return { rows, total: totalRow!.n };
}

export async function listPartBrands(params: ListParams, filters: { oem?: string } = {}): Promise<{ rows: PartBrandRow[]; total: number }> {
  await requirePlatform("parts_master");
  const q = params.q?.trim();
  const where = and(
    q ? ilike(partBrandMaster.name, likePattern(q)) : undefined,
    filters.oem === "oem" ? eq(partBrandMaster.isOem, true) : filters.oem === "aftermarket" ? eq(partBrandMaster.isOem, false) : undefined,
  );
  const sortCol = { name: partBrandMaster.name, parts: partsOfBrand }[params.sort?.field ?? "name"] ?? partBrandMaster.name;
  const order = params.sort?.dir === "desc" ? desc(sortCol) : asc(sortCol);
  const [rows, [totalRow]] = await Promise.all([
    db
      .select({ id: partBrandMaster.id, name: partBrandMaster.name, isOem: partBrandMaster.isOem, parts: partsOfBrand })
      .from(partBrandMaster)
      .where(where)
      .orderBy(order, asc(partBrandMaster.name))
      .limit(params.size)
      .offset(offsetOf(params)),
    db.select({ n: count() }).from(partBrandMaster).where(where),
  ]);
  return { rows, total: totalRow!.n };
}
