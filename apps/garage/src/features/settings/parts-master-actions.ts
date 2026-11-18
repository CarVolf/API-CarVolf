"use server";

import { and, count, eq, isNull, ne, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db } from "@/server/db";
import { garagePartBrand, garagePartCategory, part, partBrandMaster, partCategoryMaster } from "@/server/db/schema";
import type { Tx } from "@/server/db/types";
import { logActivity } from "@/server/audit";
import { assertCan, ForbiddenError, type GarageContext } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { garagePartBrandSchema, garagePartCategorySchema, type GaragePartBrandInput, type GaragePartCategoryInput } from "./parts-master-schemas";

/*
 * Settings → Parts Master. Garage-scoped, settings.settings right (same as tax rates).
 * A rename rewrites the name snapshot on the garage's parts in the same transaction, so the
 * catalogue filters and documents read the new name. Delete is refused while live parts use it.
 */

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const CHECK_FIELDS = "Check the highlighted fields.";
const sameName = (col: PgColumn, name: string) => sql`lower(${col}) = lower(${name})`;

function isUniqueViolation(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

async function liveParts(tx: Tx, garageId: string, where: SQL) {
  const [row] = await tx
    .select({ n: count() })
    .from(part)
    .where(and(eq(part.garageId, garageId), isNull(part.deletedAt), where));
  return row?.n ?? 0;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GONE: ActionResult<never> = { ok: false, message: "This entry no longer exists." };

const partsPhrase = (n: number) => `${n.toLocaleString("en-IN")} part${n === 1 ? " uses" : "s use"} it`;

// ---------- Categories ----------

export async function saveGaragePartCategory(id: string | null, input: GaragePartCategoryInput): Promise<ActionResult<{ id: string }>> {
  let ctx: GarageContext;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  if (id !== null && !UUID_RE.test(id)) return GONE;
  const parsed = garagePartCategorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;

  const [[shared], [own]] = await Promise.all([
    db.select({ id: partCategoryMaster.id }).from(partCategoryMaster).where(sameName(partCategoryMaster.name, v.name)).limit(1),
    db
      .select({ id: garagePartCategory.id })
      .from(garagePartCategory)
      .where(and(eq(garagePartCategory.garageId, g), sameName(garagePartCategory.name, v.name), id ? ne(garagePartCategory.id, id) : undefined))
      .limit(1),
  ]);
  if (shared) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} is already in the CarVolf list. Pick it when adding a part.`] } };
  if (own) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} already exists.`] } };

  try {
    const saved = await db.transaction(async (tx) => {
      if (!id) {
        const [row] = await tx.insert(garagePartCategory).values({ garageId: g, ...v }).returning();
        await logActivity(tx, ctx, { action: "create", entityType: "garage_part_category", entityId: row!.id, summary: `Added part category ${v.name}`, after: v });
        return row!;
      }
      const [before] = await tx
        .select()
        .from(garagePartCategory)
        .where(and(eq(garagePartCategory.id, id), eq(garagePartCategory.garageId, g)));
      if (!before) return null;
      const [row] = await tx.update(garagePartCategory).set(v).where(and(eq(garagePartCategory.id, id), eq(garagePartCategory.garageId, g))).returning();
      if (before.name !== v.name) {
        await tx.update(part).set({ category: v.name }).where(and(eq(part.garageId, g), eq(part.garageCategoryId, id)));
      }
      await logActivity(tx, ctx, {
        action: "update",
        entityType: "garage_part_category",
        entityId: id,
        summary: `Updated part category ${v.name}`,
        before: { name: before.name, hsnCode: before.hsnCode, defaultTaxRate: before.defaultTaxRate },
        after: v,
      });
      return row!;
    });
    if (!saved) return { ok: false, message: "This category no longer exists." };
    return { ok: true, data: { id: saved.id }, message: id ? `${v.name} updated.` : `${v.name} added.` };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} already exists.`] } };
    throw err;
  }
}

export async function deleteGaragePartCategory(id: string): Promise<ActionResult> {
  let ctx: GarageContext;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  if (!UUID_RE.test(id)) return GONE;
  const g = ctx.garage.id;
  const result = await db.transaction(async (tx) => {
    const n = await liveParts(tx, g, eq(part.garageCategoryId, id));
    if (n) return { refused: `${partsPhrase(n)}. Move those parts to another category first.` };
    const [row] = await tx
      .delete(garagePartCategory)
      .where(and(eq(garagePartCategory.id, id), eq(garagePartCategory.garageId, g)))
      .returning();
    if (row) await logActivity(tx, ctx, { action: "delete", entityType: "garage_part_category", entityId: id, summary: `Deleted part category ${row.name}`, before: row });
    return { row };
  });
  if ("refused" in result) return { ok: false, message: result.refused! };
  if (!result.row) return { ok: false, message: "This category no longer exists." };
  return { ok: true, data: undefined, message: `${result.row.name} removed.` };
}

// ---------- Brands ----------

export async function saveGaragePartBrand(id: string | null, input: GaragePartBrandInput): Promise<ActionResult<{ id: string }>> {
  let ctx: GarageContext;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  if (id !== null && !UUID_RE.test(id)) return GONE;
  const parsed = garagePartBrandSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;

  const [[shared], [own]] = await Promise.all([
    db.select({ id: partBrandMaster.id }).from(partBrandMaster).where(sameName(partBrandMaster.name, v.name)).limit(1),
    db
      .select({ id: garagePartBrand.id })
      .from(garagePartBrand)
      .where(and(eq(garagePartBrand.garageId, g), sameName(garagePartBrand.name, v.name), id ? ne(garagePartBrand.id, id) : undefined))
      .limit(1),
  ]);
  if (shared) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} is already in the CarVolf list. Pick it when adding a part.`] } };
  if (own) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} already exists.`] } };

  try {
    const saved = await db.transaction(async (tx) => {
      if (!id) {
        const [row] = await tx.insert(garagePartBrand).values({ garageId: g, ...v }).returning();
        await logActivity(tx, ctx, { action: "create", entityType: "garage_part_brand", entityId: row!.id, summary: `Added brand ${v.name}`, after: v });
        return row!;
      }
      const [before] = await tx
        .select()
        .from(garagePartBrand)
        .where(and(eq(garagePartBrand.id, id), eq(garagePartBrand.garageId, g)));
      if (!before) return null;
      const [row] = await tx.update(garagePartBrand).set(v).where(and(eq(garagePartBrand.id, id), eq(garagePartBrand.garageId, g))).returning();
      if (before.name !== v.name) {
        await tx.update(part).set({ brand: v.name }).where(and(eq(part.garageId, g), eq(part.garageBrandId, id)));
      }
      await logActivity(tx, ctx, { action: "update", entityType: "garage_part_brand", entityId: id, summary: `Updated brand ${v.name}`, before: { name: before.name }, after: v });
      return row!;
    });
    if (!saved) return { ok: false, message: "This brand no longer exists." };
    return { ok: true, data: { id: saved.id }, message: id ? `${v.name} updated.` : `${v.name} added.` };
  } catch (err) {
    if (isUniqueViolation(err)) return { ok: false, message: CHECK_FIELDS, fieldErrors: { name: [`${v.name} already exists.`] } };
    throw err;
  }
}

export async function deleteGaragePartBrand(id: string): Promise<ActionResult> {
  let ctx: GarageContext;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  if (!UUID_RE.test(id)) return GONE;
  const g = ctx.garage.id;
  const result = await db.transaction(async (tx) => {
    const n = await liveParts(tx, g, eq(part.garageBrandId, id));
    if (n) return { refused: `${partsPhrase(n)}. Change the brand on those parts first.` };
    const [row] = await tx
      .delete(garagePartBrand)
      .where(and(eq(garagePartBrand.id, id), eq(garagePartBrand.garageId, g)))
      .returning();
    if (row) await logActivity(tx, ctx, { action: "delete", entityType: "garage_part_brand", entityId: id, summary: `Deleted brand ${row.name}`, before: row });
    return { row };
  });
  if ("refused" in result) return { ok: false, message: result.refused! };
  if (!result.row) return { ok: false, message: "This brand no longer exists." };
  return { ok: true, data: undefined, message: `${result.row.name} removed.` };
}
