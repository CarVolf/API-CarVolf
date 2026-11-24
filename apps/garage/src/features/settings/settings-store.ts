import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/server/db";
import { garageModuleOverride, garageSetting, garageSubscription, planModule } from "@/server/db/schema";
import { enabledModules, WORKFLOW_MODULES, type WorkflowModule } from "@/lib/access";
import { LIVE_SUBSCRIPTION_STATUSES } from "@/features/subscription/rules";
import type { DbOrTx } from "@/server/db/types";
import { alertDefaults, documentDefaults } from "@/features/platform/console-settings/store";
import { parseAlertSettings, parseDepartments, parseDocumentSettings, parseWorkflowSettings, type AlertSettings, type DocumentSettings, type WorkflowSettings } from "./settings-schemas";

/*
 * Read access to garage_setting rows for any phase (estimates read estimateValidityDays,
 * gate passes read gatePassOtpMinutes, notifications read alerts). Always returns a full,
 * typed object: missing rows and fields fall back to the defaults in settings-schemas.ts.
 */

export const SETTING_KEYS = { documents: "documents", alerts: "alerts", workflow: "workflow", departments: "departments" } as const;
export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

async function readSetting(garageId: string, key: SettingKey, tx: DbOrTx = db): Promise<unknown> {
  const [row] = await tx
    .select({ value: garageSetting.value })
    .from(garageSetting)
    .where(and(eq(garageSetting.garageId, garageId), eq(garageSetting.key, key)));
  return row?.value;
}

/** The garage's own saved terms; without them, the platform's (Console Settings → Document Terms). */
export async function getDocumentSettings(garageId: string, tx?: DbOrTx): Promise<DocumentSettings> {
  const own = await readSetting(garageId, SETTING_KEYS.documents, tx);
  return own === undefined ? documentDefaults(tx) : parseDocumentSettings(own);
}

/** The garage's own saved alerts; without them, the platform's (Console Settings → Default Alerts). */
export async function getAlertSettings(garageId: string, tx?: DbOrTx): Promise<AlertSettings> {
  const own = await readSetting(garageId, SETTING_KEYS.alerts, tx);
  return own === undefined ? alertDefaults(tx) : parseAlertSettings(own);
}

/** The garage's departments, for the staff form. */
export async function getDepartments(garageId: string, tx?: DbOrTx): Promise<string[]> {
  return parseDepartments(await readSetting(garageId, SETTING_KEYS.departments, tx));
}

/** Optional service steps (Check-In, Inspections, QC) this garage has switched on. */
export async function getWorkflowSettings(garageId: string, tx?: DbOrTx): Promise<WorkflowSettings> {
  return parseWorkflowSettings(await readSetting(garageId, SETTING_KEYS.workflow, tx));
}

/** Workflow steps the garage's plan (with platform overrides) includes, so it may switch them on. */
export async function workflowStepsInPlan(garageId: string, tx: DbOrTx = db): Promise<WorkflowModule[]> {
  const [plan, overrides] = await Promise.all([
    tx
      .select({ key: planModule.moduleKey })
      .from(garageSubscription)
      .innerJoin(planModule, eq(planModule.planId, garageSubscription.planId))
      .where(and(eq(garageSubscription.garageId, garageId), inArray(garageSubscription.status, [...LIVE_SUBSCRIPTION_STATUSES]))),
    tx.select({ moduleKey: garageModuleOverride.moduleKey, enabled: garageModuleOverride.enabled }).from(garageModuleOverride).where(eq(garageModuleOverride.garageId, garageId)),
  ]);
  const has = enabledModules(plan.map((p) => p.key), overrides);
  return WORKFLOW_MODULES.filter((m) => has.includes(m));
}

/** Upsert inside the caller's transaction. */
export async function writeSetting(tx: DbOrTx, garageId: string, key: SettingKey, value: unknown, userId: string) {
  await tx
    .insert(garageSetting)
    .values({ garageId, key, value, updatedBy: userId })
    .onConflictDoUpdate({ target: [garageSetting.garageId, garageSetting.key], set: { value, updatedBy: userId, updatedAt: new Date() } });
}
