"use server";

import { sql } from "drizzle-orm";
import { part, partBrandMaster, partCategoryMaster } from "@bms-carvolf/database/schema";
import { assertPlatform } from "../../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { countOf, deleteMaster, plural, refused, saveMaster } from "./server";
import { partBrandSpec, partCategorySpec } from "./master-specs";
import { partBrandSchema, partCategorySchema, type PartBrandInput, type PartCategoryInput } from "./schemas";

export async function savePartCategory(id: string | null, input: PartCategoryInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = partCategorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  return saveMaster(ctx, partCategorySpec(id, parsed.data));
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
export async function deletePartCategory(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: partCategoryMaster,
    entityType: "part_category_master",
    noun: "part category",
    id,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const n = await countOf(tx, sql`select count(*) as n from ${part} where ${part.categoryId} = ${id}`);
      return n ? `Garages file ${plural(n, "part")} under it, so it stays.` : null;
    },
  });
}

export async function savePartBrand(id: string | null, input: PartBrandInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = partBrandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  return saveMaster(ctx, partBrandSpec(id, parsed.data));
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
export async function deletePartBrand(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("parts_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: partBrandMaster,
    entityType: "part_brand_master",
    noun: "brand",
    id,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const n = await countOf(tx, sql`select count(*) as n from ${part} where ${part.brandId} = ${id}`);
      return n ? `Garages stock ${plural(n, "part")} of this brand, so it stays.` : null;
    },
  });
}
