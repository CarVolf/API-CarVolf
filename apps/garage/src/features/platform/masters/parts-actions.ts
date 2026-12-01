"use server";

import { and, ne, sql } from "drizzle-orm";
import { part, partBrandMaster, partCategoryMaster } from "@bms-carvolf/database/schema";
import { assertPlatform } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { countOf, deleteMaster, plural, refused, saveMaster, UUID_RE } from "./server";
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
  const v = parsed.data;
  return saveMaster(ctx, {
    table: partCategoryMaster,
    entityType: "part_category_master",
    noun: "part category",
    id,
    values: v,
    label: v.name,
    conflict: async (tx) => {
      const [dup] = await tx
        .select({ id: partCategoryMaster.id })
        .from(partCategoryMaster)
        .where(and(sql`lower(${partCategoryMaster.name}) = lower(${v.name})`, id && UUID_RE.test(id) ? ne(partCategoryMaster.id, id) : undefined))
        .limit(1);
      return dup ? { name: [`${v.name} already exists.`] } : null;
    },
  });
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
  const v = parsed.data;
  return saveMaster(ctx, {
    table: partBrandMaster,
    entityType: "part_brand_master",
    noun: "brand",
    id,
    values: v,
    label: v.name,
    conflict: async (tx) => {
      const [dup] = await tx
        .select({ id: partBrandMaster.id })
        .from(partBrandMaster)
        .where(and(sql`lower(${partBrandMaster.name}) = lower(${v.name})`, id && UUID_RE.test(id) ? ne(partBrandMaster.id, id) : undefined))
        .limit(1);
      return dup ? { name: [`${v.name} already exists.`] } : null;
    },
  });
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
