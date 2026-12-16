import "server-only";
import { connection } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../server/db";
import { documentSequence, garage } from "@bms-carvolf/database/schema";
import { requireModule } from "../../server/auth/session";
import { sequencePeriod } from "../../lib/numbering";
import { numberPrefixes } from "../../server/db/sequence";
import { cachedTaxRates } from "../../server/reference-cache";
import { NUMBERING_SERIES, numberingRows } from "./numbering";
import { pendingChanges } from "./change-requests";
import { getAlertSettings, getDocumentSettings, getInventorySettings, getWorkflowSettings, workflowStepsInPlan } from "./settings-store";

export async function getSettingsData() {
  const ctx = await requireModule("settings");
  const g = ctx.garage.id;
  await connection(); // the current period depends on today's date: render at request time
  const now = new Date();
  const periods = [...new Set(NUMBERING_SERIES.map((s) => sequencePeriod(s.kind, now)))];

  const [[company], rates, counters, pending, documents, alerts, workflow, workflowInPlan, prefixes, inventory] = await Promise.all([
    db
      .select({ id: garage.id, code: garage.code, name: garage.name, legalName: garage.legalName, gstin: garage.gstin, pan: garage.pan, phone: garage.phone, email: garage.email, website: garage.website })
      .from(garage)
      .where(eq(garage.id, g)),
    cachedTaxRates(g),
    db
      .select({ kind: documentSequence.kind, period: documentSequence.period, nextValue: documentSequence.nextValue })
      .from(documentSequence)
      .where(and(eq(documentSequence.garageId, g), inArray(documentSequence.period, periods))),
    pendingChanges(g, "garage", [g]),
    getDocumentSettings(g),
    getAlertSettings(g),
    getWorkflowSettings(g),
    workflowStepsInPlan(g),
    numberPrefixes(db, g),
    getInventorySettings(g),
  ]);

  return {
    ctx,
    company: company!,
    pending: pending[g] ?? {},
    rates,
    numbering: numberingRows(ctx.garage.code, counters, now, prefixes),
    documents,
    alerts,
    workflow,
    workflowInPlan,
    inventory,
  };
}
