"use server";

import { and, eq, ne } from "drizzle-orm";
import { db } from "../../server/db";
import { updateGarageTags } from "../../server/cache-tags";
import { garage, taxRate } from "@bms-carvolf/database/schema";
import { logActivity } from "../../server/audit";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { fileChangeRequest, PendingChangeError } from "./change-requests";
import { SETTING_KEYS, getAlertSettings, getDocumentSettings, getInventorySettings, getWorkflowSettings, workflowStepsInPlan, writeSetting } from "./settings-store";
import {
  alertSettingsSchema,
  companySchema,
  documentSettingsSchema,
  formatRateBp,
  inventorySettingsSchema,
  taxRateSchema,
  workflowSettingsSchema,
  type AlertSettings,
  type CompanyInput,
  type DocumentSettingsInput,
  type InventorySettings,
  type TaxRateInput,
  type WorkflowSettings,
} from "./settings-schemas";
import { isUuid, GONE_RESULT } from "../../lib/validation";
import { resyncOpenJobCards } from "../job-sheets/stock-mode";

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const CHECK_FIELDS = "Check the highlighted fields.";

function diff<T extends Record<string, unknown>>(before: T, next: Partial<T>) {
  const after = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])));
  const prev = Object.fromEntries(Object.keys(after).map((k) => [k, before[k]]));
  return { before: prev, after };
}

/** Company tab. GSTIN goes to CarVolf approval; the other fields save directly. */
export async function updateCompany(input: CompanyInput): Promise<ActionResult<{ requested: boolean }>> {
  let ctx;
  try {
    ctx = await assertCan("settings", "edit");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = companySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;

  const [current] = await db
    .select({ legalName: garage.legalName, pan: garage.pan, phone: garage.phone, email: garage.email, website: garage.website, gstin: garage.gstin })
    .from(garage)
    .where(eq(garage.id, ctx.garage.id));
  if (!current) return { ok: false, message: "This garage no longer exists." };

  const next = { legalName: v.legalName ?? null, pan: v.pan ?? null, phone: v.phone ?? null, email: v.email ?? null, website: v.website ?? null };
  try {
    const requested = await db.transaction(async (tx) => {
      const changes = diff(current, next);
      if (Object.keys(changes.after).length) {
        await tx.update(garage).set(next).where(eq(garage.id, ctx.garage.id));
        await logActivity(tx, ctx, { action: "update", entityType: "garage", entityId: ctx.garage.id, summary: "Updated company details", ...changes });
      }
      const r = await fileChangeRequest(tx, ctx, {
        entityType: "garage",
        entityId: ctx.garage.id,
        field: "gstin",
        label: "GSTIN",
        currentValue: current.gstin,
        requestedValue: v.gstin ?? null,
      });
      return r === "filed";
    });
    return { ok: true, data: { requested }, message: requested ? "Saved. GSTIN change sent to CarVolf for approval." : "Company details saved." };
  } catch (err) {
    if (err instanceof PendingChangeError) return { ok: false, message: err.message, fieldErrors: { gstin: [err.message] } };
    throw err;
  }
}

/** Create (no id) or update a tax rate. Marking one default clears the others. */
export async function saveTaxRate(id: string | null, input: TaxRateInput): Promise<ActionResult<{ id: string }>> {
  if ((id !== null && !isUuid(id))) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = taxRateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const g = ctx.garage.id;

  const [clash] = await db
    .select({ id: taxRate.id })
    .from(taxRate)
    .where(and(eq(taxRate.garageId, g), eq(taxRate.category, v.category), id ? ne(taxRate.id, id) : undefined));
  if (clash) {
    const message = "This category already has a rate. Edit that row instead.";
    return { ok: false, message, fieldErrors: { category: [message] } };
  }

  const values = { category: v.category, hsnSac: v.hsnSac ?? null, rate: v.rate, isDefault: v.isDefault };
  const summary = `${v.category} at ${formatRateBp(v.rate)}`;
  const saved = await db.transaction(async (tx) => {
    if (v.isDefault) {
      await tx
        .update(taxRate)
        .set({ isDefault: false })
        .where(and(eq(taxRate.garageId, g), eq(taxRate.isDefault, true), id ? ne(taxRate.id, id) : undefined));
    }
    if (id) {
      const [before] = await tx.select().from(taxRate).where(and(eq(taxRate.id, id), eq(taxRate.garageId, g)));
      if (!before) return null;
      await tx.update(taxRate).set(values).where(and(eq(taxRate.id, id), eq(taxRate.garageId, g)));
      await logActivity(tx, ctx, { action: "update", entityType: "tax_rate", entityId: id, summary: `Updated tax rate ${summary}`, ...diff(before, values) });
      return { id };
    }
    const [row] = await tx.insert(taxRate).values({ garageId: g, ...values }).returning({ id: taxRate.id });
    await logActivity(tx, ctx, { action: "create", entityType: "tax_rate", entityId: row!.id, summary: `Added tax rate ${summary}`, after: values });
    return row!;
  });
  if (!saved) return { ok: false, message: "This tax rate no longer exists." };
  updateGarageTags(g, "tax");
  return { ok: true, data: saved, message: id ? "Tax rate updated." : "Tax rate added." };
}

export async function deleteTaxRate(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const removed = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(taxRate)
      .where(and(eq(taxRate.id, id), eq(taxRate.garageId, ctx.garage.id)))
      .returning();
    if (row) {
      await logActivity(tx, ctx, { action: "delete", entityType: "tax_rate", entityId: id, summary: `Deleted tax rate ${row.category}`, before: row });
    }
    return row;
  });
  if (!removed) return { ok: false, message: "This tax rate no longer exists." };
  updateGarageTags(ctx.garage.id, "tax");
  return { ok: true, data: undefined, message: `${removed.category} removed.` };
}

export async function saveDocumentSettings(input: DocumentSettingsInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = documentSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  await db.transaction(async (tx) => {
    const before = await getDocumentSettings(ctx.garage.id, tx);
    await writeSetting(tx, ctx.garage.id, SETTING_KEYS.documents, v, ctx.user.id);
    await logActivity(tx, ctx, { action: "update", entityType: "garage_setting", entityId: SETTING_KEYS.documents, summary: "Updated document settings", ...diff(before, v) });
  });
  updateGarageTags(ctx.garage.id, "settings");
  return { ok: true, data: undefined, message: "Document settings saved." };
}

export async function saveAlertSettings(input: AlertSettings): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = alertSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  await db.transaction(async (tx) => {
    const before = await getAlertSettings(ctx.garage.id, tx);
    await writeSetting(tx, ctx.garage.id, SETTING_KEYS.alerts, v, ctx.user.id);
    await logActivity(tx, ctx, { action: "update", entityType: "garage_setting", entityId: SETTING_KEYS.alerts, summary: "Updated alert settings", ...diff(before, v) });
  });
  updateGarageTags(ctx.garage.id, "settings");
  return { ok: true, data: undefined, message: "Alert settings saved." };
}

const STEP_LABELS = { check_in: "Check-In", inspections: "Inspections", qc: "Quality Control" } as const;

/** Workflow tab: which optional service steps (Check-In, Inspections, QC) this garage uses. */
export async function saveWorkflowSettings(input: WorkflowSettings): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  // Which service steps a garage runs is CarVolf's setting, changed in support mode only.
  if (!ctx.support) return { ok: false, message: "Only CarVolf can change the service workflow. Contact CarVolf support." };
  const parsed = workflowSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const inPlan = await workflowStepsInPlan(ctx.garage.id);
  const missing = (Object.keys(STEP_LABELS) as (keyof typeof STEP_LABELS)[]).filter((k) => v[k] && !inPlan.includes(k));
  if (missing.length) return { ok: false, message: `${missing.map((k) => STEP_LABELS[k]).join(" and ")} ${missing.length === 1 ? "isn't" : "aren't"} in your plan.` };
  await db.transaction(async (tx) => {
    const before = await getWorkflowSettings(ctx.garage.id, tx);
    await writeSetting(tx, ctx.garage.id, SETTING_KEYS.workflow, v, ctx.user.id);
    await logActivity(tx, ctx, { action: "update", entityType: "garage_setting", entityId: SETTING_KEYS.workflow, summary: "Updated service workflow", ...diff(before, v) });
  });
  updateGarageTags(ctx.garage.id, "settings");
  return { ok: true, data: undefined, message: "Service workflow saved." };
}

/**
 * Inventory tab: whether staff see stock quantities or only In Stock / Out of Stock. The garage's
 * admin (settings right) and CarVolf Super Admin in support mode can change it.
 */
export async function saveInventorySettings(input: InventorySettings): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertCan("settings", "settings");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = inventorySettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: CHECK_FIELDS, fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const actor = { garageId: ctx.garage.id, userId: ctx.user.id };
  const resynced = await db.transaction(async (tx) => {
    const before = await getInventorySettings(ctx.garage.id, tx);
    if (before.trackQuantity === v.trackQuantity) return 0;
    // Open job cards hold parts in the old mode's terms; see features/job-sheets/stock-mode.ts.
    const off = !v.trackQuantity ? await resyncOpenJobCards(tx, actor, false) : 0;
    await writeSetting(tx, ctx.garage.id, SETTING_KEYS.inventory, v, ctx.user.id);
    const on = v.trackQuantity ? await resyncOpenJobCards(tx, actor, true) : 0;
    const cards = off + on;
    await logActivity(tx, ctx, {
      action: "update",
      entityType: "garage_setting",
      entityId: SETTING_KEYS.inventory,
      summary: `${v.trackQuantity ? "Turned on" : "Turned off"} stock quantity tracking${cards ? `; re-checked parts on ${cards} open job card${cards === 1 ? "" : "s"}` : ""}`,
      ...diff(before, v),
    });
    return cards;
  });
  updateGarageTags(ctx.garage.id, "settings");
  const base = v.trackQuantity ? "Stock quantities are tracked from now on." : "Stock is no longer counted. Mark parts In Stock or Out of Stock in Inventory.";
  return { ok: true, data: undefined, message: resynced ? `${base} Parts on ${resynced} open job card${resynced === 1 ? "" : "s"} were re-checked.` : base };
}
