import "server-only";
import { connection } from "next/server";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { documentSequence, garage, garagePartBrand, garagePartCategory, partBrandMaster, partCategoryMaster, taxRate } from "@/server/db/schema";
import { inGarage } from "@/server/db/scope";
import { requireModule } from "@/server/auth/session";
import { sequencePeriod } from "@/lib/numbering";
import { NUMBERING_SERIES, numberingRows } from "./numbering";
import { pendingChanges } from "./change-requests";
import { getAlertSettings, getDocumentSettings, getWorkflowSettings, workflowStepsInPlan } from "./settings-store";

/** Live parts of this garage filed under a garage category / brand (correlated, outer table qualified). */
const partsUsing = (column: "garage_category_id" | "garage_brand_id", outer: string) =>
  sql<number>`(select count(*) from "part" where "part"."garage_id" = ${sql.raw(`"${outer}"."garage_id"`)} and "part"."deleted_at" is null and ${sql.raw(`"part"."${column}" = "${outer}"."id"`)})::int`;

/** Settings → Parts Master: the garage's own categories and brands, plus the size of the shared lists. */
async function partsMaster(g: string) {
  const [categories, brands, [sharedCategories], [sharedBrands]] = await Promise.all([
    db
      .select({
        id: garagePartCategory.id,
        name: garagePartCategory.name,
        hsnCode: garagePartCategory.hsnCode,
        defaultTaxRate: garagePartCategory.defaultTaxRate,
        parts: partsUsing("garage_category_id", "garage_part_category"),
      })
      .from(garagePartCategory)
      .where(inGarage(garagePartCategory, g))
      .orderBy(asc(garagePartCategory.name)),
    db
      .select({ id: garagePartBrand.id, name: garagePartBrand.name, parts: partsUsing("garage_brand_id", "garage_part_brand") })
      .from(garagePartBrand)
      .where(inGarage(garagePartBrand, g))
      .orderBy(asc(garagePartBrand.name)),
    db.select({ n: count() }).from(partCategoryMaster),
    db.select({ n: count() }).from(partBrandMaster),
  ]);
  return { categories, brands, shared: { categories: sharedCategories?.n ?? 0, brands: sharedBrands?.n ?? 0 } };
}

export async function getSettingsData() {
  const ctx = await requireModule("settings");
  const g = ctx.garage.id;
  await connection(); // the current period depends on today's date: render at request time
  const now = new Date();
  const periods = [...new Set(NUMBERING_SERIES.map((s) => sequencePeriod(s.kind, now)))];

  const [[company], rates, counters, pending, documents, alerts, parts, workflow, workflowInPlan] = await Promise.all([
    db
      .select({ id: garage.id, code: garage.code, name: garage.name, legalName: garage.legalName, gstin: garage.gstin, pan: garage.pan, phone: garage.phone, email: garage.email, website: garage.website })
      .from(garage)
      .where(eq(garage.id, g)),
    db
      .select({ id: taxRate.id, category: taxRate.category, hsnSac: taxRate.hsnSac, rate: taxRate.rate, isDefault: taxRate.isDefault })
      .from(taxRate)
      .where(inGarage(taxRate, g))
      .orderBy(asc(taxRate.category)),
    db
      .select({ kind: documentSequence.kind, period: documentSequence.period, nextValue: documentSequence.nextValue })
      .from(documentSequence)
      .where(and(eq(documentSequence.garageId, g), inArray(documentSequence.period, periods))),
    pendingChanges(g, "garage", [g]),
    getDocumentSettings(g),
    getAlertSettings(g),
    partsMaster(g),
    getWorkflowSettings(g),
    workflowStepsInPlan(g),
  ]);

  return {
    ctx,
    company: company!,
    pending: pending[g] ?? {},
    rates,
    numbering: numberingRows(ctx.garage.code, counters, now),
    documents,
    alerts,
    parts,
    workflow,
    workflowInPlan,
  };
}
