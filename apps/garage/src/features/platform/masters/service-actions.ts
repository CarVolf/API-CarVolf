"use server";

import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { garage, garageService, partCategoryMaster, plan, planService, serviceCategory, serviceMaster, serviceMasterPart } from "@/server/db/schema";
import { assertPlatform } from "@/server/auth/session";
import { logPlatformActivity } from "@/server/platform-audit";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { formatINR } from "@/lib/format";
import { fromMilli, toMilli } from "@/lib/quantity";
import type { Tx } from "@/server/db/types";
import { countOf, deleteMaster, lockMaster, plural, refused, saveMaster, UUID_RE } from "./server";
import {
  bulkResetSchema,
  categorySchema,
  rupeesInputToPaise,
  serviceSchema,
  type BulkResetInput,
  type CategoryInput,
  type ServiceInput,
} from "./schemas";

// ---------- Categories ----------

export async function saveServiceCategory(id: string | null, input: CategoryInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  return saveMaster(ctx, {
    table: serviceCategory,
    entityType: "service_category",
    noun: "category",
    id,
    // New categories go to the end of the list.
    values: id ? { name: v.name } : { name: v.name, sortOrder: sql`coalesce((select max(${serviceCategory.sortOrder}) + 1 from ${serviceCategory}), 0)` },
    label: v.name,
    audit: { name: v.name },
    conflict: async (tx) => {
      const [dup] = await tx
        .select({ id: serviceCategory.id })
        .from(serviceCategory)
        .where(and(sql`lower(${serviceCategory.name}) = lower(${v.name})`, id && UUID_RE.test(id) ? ne(serviceCategory.id, id) : undefined))
        .limit(1);
      return dup ? { name: [`${v.name} already exists.`] } : null;
    },
  });
}

export async function deleteServiceCategory(id: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    table: serviceCategory,
    entityType: "service_category",
    noun: "category",
    id,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const n = await countOf(tx, sql`select count(*) as n from ${serviceMaster} where ${serviceMaster.categoryId} = ${id}`);
      return n ? `It has ${plural(n, "service")}. Move or delete them first.` : null;
    },
  });
}

/** Move a category one place up or down. Positions are renumbered 0..n-1 so gaps and ties from old data disappear. */
export async function moveServiceCategory(id: string, direction: "up" | "down"): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  if (!UUID_RE.test(id) || (direction !== "up" && direction !== "down")) return { ok: false, message: "This category no longer exists." };
  const outcome = await db.transaction(async (tx) => {
    await lockMaster(tx, "service_category");
    const rows = await tx
      .select({ id: serviceCategory.id, name: serviceCategory.name, sortOrder: serviceCategory.sortOrder })
      .from(serviceCategory)
      .orderBy(asc(serviceCategory.sortOrder), asc(serviceCategory.name));
    const from = rows.findIndex((r) => r.id === id);
    if (from === -1) return "This category no longer exists.";
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= rows.length) return null;
    const order = [...rows];
    [order[from], order[to]] = [order[to]!, order[from]!];
    for (const [i, r] of order.entries()) {
      if (r.sortOrder !== i) await tx.update(serviceCategory).set({ sortOrder: i }).where(eq(serviceCategory.id, r.id));
    }
    await logPlatformActivity(tx, ctx, null, {
      action: "update",
      entityType: "service_category",
      entityId: id,
      summary: `Moved category ${rows[from]!.name} ${direction}`,
      before: { position: from + 1 },
      after: { position: to + 1 },
    });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: undefined };
}

// ---------- Services ----------

export async function saveService(id: string | null, input: ServiceInput): Promise<ActionResult<{ id: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;
  const values = {
    categoryId: v.categoryId,
    name: v.name,
    description: v.description,
    sacCode: v.sacCode,
    defaultPrice: rupeesInputToPaise(v.price),
    defaultMinutes: Number(v.minutes),
    taxRate: v.taxRate,
    status: v.status,
  };
  let before: MasterSnapshot | null = null;
  return saveMaster(ctx, {
    table: serviceMaster,
    entityType: "service_master",
    noun: "service",
    id,
    // A new service goes to the end of its category's drag order.
    values: id ? values : { ...values, sortOrder: sql`(select coalesce(max(${serviceMaster.sortOrder}) + 1, 0) from ${serviceMaster} where ${serviceMaster.categoryId} = ${v.categoryId})` },
    audit: values,
    label: v.name,
    children: async (tx, serviceId) => {
      const parts = await replaceServiceParts(tx, serviceId, v.parts);
      const garages = await passToGarages(tx, before, { id: serviceId, ...values });
      return parts || garages ? { ...parts, ...garages } : null;
    },
    conflict: async (tx) => {
      // The service as it was, so the garages' untouched copies can follow the edit.
      if (id && UUID_RE.test(id)) {
        const [row] = await tx
          .select({
            name: serviceMaster.name,
            sacCode: serviceMaster.sacCode,
            defaultPrice: serviceMaster.defaultPrice,
            defaultMinutes: serviceMaster.defaultMinutes,
            taxRate: serviceMaster.taxRate,
            status: serviceMaster.status,
            categoryId: serviceMaster.categoryId,
          })
          .from(serviceMaster)
          .where(eq(serviceMaster.id, id));
        before = row ?? null;
      }
      const cats = v.parts.map((p) => p.partCategoryId);
      if (cats.length) {
        const found = await tx.select({ id: partCategoryMaster.id }).from(partCategoryMaster).where(inArray(partCategoryMaster.id, cats));
        if (found.length !== new Set(cats).size) return { parts: ["A part type no longer exists. Choose again."] };
      }
      const [cat] = await tx.select({ id: serviceCategory.id }).from(serviceCategory).where(eq(serviceCategory.id, v.categoryId));
      if (!cat) return { categoryId: ["This category no longer exists."] };
      const [dup] = await tx
        .select({ id: serviceMaster.id })
        .from(serviceMaster)
        .where(
          and(
            eq(serviceMaster.categoryId, v.categoryId),
            sql`lower(${serviceMaster.name}) = lower(${v.name})`,
            id && UUID_RE.test(id) ? ne(serviceMaster.id, id) : undefined,
          ),
        )
        .limit(1);
      return dup ? { name: [`This category already has ${v.name}.`] } : null;
    },
  });
}

/** `force`: Super Admin deletes it even though garages use it (they keep their own copy). */
type MasterSnapshot = {
  name: string;
  sacCode: string | null;
  defaultPrice: number;
  defaultMinutes: number;
  taxRate: number;
  status: string;
  categoryId: string;
};

/**
 * Pass a master service change on to the garages:
 *   - edits reach every garage copy field by field, but only where the garage still has the old
 *     master value (a garage's own name, price, time or GST is never overwritten);
 *   - a service that becomes active (new, or switched back on) is added to every garage whose
 *     live plan offers it (no service list = every active service).
 * Returns what changed, for the audit entry.
 */
async function passToGarages(tx: Tx, before: MasterSnapshot | null, after: MasterSnapshot & { id: string }) {
  const out: Record<string, unknown> = {};
  const catName = async (id: string) => (await tx.select({ name: serviceCategory.name }).from(serviceCategory).where(eq(serviceCategory.id, id)))[0]?.name ?? null;
  const newCategory = await catName(after.categoryId);

  if (before) {
    const oldCategory = before.categoryId === after.categoryId ? newCategory : await catName(before.categoryId);
    const updates: [string, unknown, unknown, string][] = [
      ["name", before.name, after.name, "name"],
      ["sac_code", before.sacCode, after.sacCode, "SAC"],
      ["price", before.defaultPrice, after.defaultPrice, "price"],
      ["minutes", before.defaultMinutes, after.defaultMinutes, "time"],
      ["tax_rate", before.taxRate, after.taxRate, "GST"],
      ["category", oldCategory, newCategory, "category"],
    ];
    for (const [col, was, now, label] of updates) {
      if (was === now) continue;
      // tenant-scope: console change to every garage's copy of one master service, where untouched
      const res = await tx.execute(
        sql`update garage_service set ${sql.raw(col)} = ${now}, updated_at = now()
            where service_master_id = ${after.id} and ${sql.raw(col)} is not distinct from ${was}
            ${col === "price" ? sql`and price_includes_tax = false` : sql``}`,
      );
      if (res.rowCount) out[`garages_${label}`] = res.rowCount;
    }
  }

  const activated = after.status === "active" && (!before || before.status !== "active");
  if (activated) {
    // tenant-scope: console adds a master service to the garages whose live plan offers it
    const res = await tx.execute(sql`insert into garage_service (id, garage_id, service_master_id, name, category, sac_code, price, minutes, tax_rate)
      select gen_random_uuid(), g.id, ${after.id}, ${after.name}, ${newCategory}, ${after.sacCode}, ${after.defaultPrice}, ${after.defaultMinutes}, ${after.taxRate}
      from garage g
      join garage_subscription s on s.garage_id = g.id and s.status in ('trialing', 'active', 'past_due')
      where g.deleted_at is null
        and (not exists (select 1 from plan_service ps where ps.plan_id = s.plan_id)
             or exists (select 1 from plan_service ps where ps.plan_id = s.plan_id and ps.service_id = ${after.id}))
        and not exists (select 1 from garage_service gs where gs.garage_id = g.id and gs.service_master_id = ${after.id})`);
    if (res.rowCount) out.garages_added = res.rowCount;
  }
  return Object.keys(out).length ? out : null;
}

/** Replace a master service's part types; returns the change for the audit entry, or null. */
async function replaceServiceParts(tx: Tx, serviceId: string, parts: { partCategoryId: string; quantity: string }[]) {
  const before = await tx
    .select({ partCategoryId: serviceMasterPart.partCategoryId, quantity: serviceMasterPart.quantity })
    .from(serviceMasterPart)
    .where(eq(serviceMasterPart.serviceId, serviceId))
    .orderBy(asc(serviceMasterPart.sortOrder));
  const key = (rows: { partCategoryId: string; quantity: string }[]) => rows.map((r) => `${r.partCategoryId}:${fromMilli(toMilli(r.quantity))}`).join(",");
  if (key(before) === key(parts)) return null;
  await tx.delete(serviceMasterPart).where(eq(serviceMasterPart.serviceId, serviceId));
  if (parts.length) await tx.insert(serviceMasterPart).values(parts.map((p, i) => ({ serviceId, partCategoryId: p.partCategoryId, quantity: fromMilli(toMilli(p.quantity)), sortOrder: i })));
  return { parts: parts.map((p) => ({ partCategoryId: p.partCategoryId, quantity: p.quantity })) };
}

export async function deleteService(id: string, force = false): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master", force ? { superAdmin: true } : undefined);
  } catch (err) {
    return refused(err);
  }
  return deleteMaster(ctx, {
    force,
    table: serviceMaster,
    entityType: "service_master",
    noun: "service",
    id,
    label: (r) => String(r.name),
    inUse: async (tx) => {
      const n = await countOf(tx, sql`select count(distinct ${garageService.garageId}) as n from ${garageService} where ${garageService.serviceMasterId} = ${id}`);
      return n ? `${plural(n, "garage")} offer it. Set it to Inactive instead.` : null;
    },
  });
}

/**
 * Drag order: put a service at `toIndex` within its category (0 = first). Rewrites the category's
 * positions so they stay 0..n-1.
 */
export async function moveService(id: string, toIndex: number): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  if (!UUID_RE.test(id) || !Number.isInteger(toIndex) || toIndex < 0) return { ok: false, message: "This service no longer exists." };
  const outcome = await db.transaction(async (tx) => {
    await lockMaster(tx, "service_master");
    const [svc] = await tx.select({ categoryId: serviceMaster.categoryId, name: serviceMaster.name }).from(serviceMaster).where(eq(serviceMaster.id, id));
    if (!svc) return "This service no longer exists.";
    const rows = await tx
      .select({ id: serviceMaster.id, sortOrder: serviceMaster.sortOrder })
      .from(serviceMaster)
      .where(eq(serviceMaster.categoryId, svc.categoryId))
      .orderBy(asc(serviceMaster.sortOrder), asc(serviceMaster.name));
    const from = rows.findIndex((r) => r.id === id);
    const to = Math.min(toIndex, rows.length - 1);
    if (from === to) return null;
    const order = [...rows];
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved!);
    for (const [i, r] of order.entries()) {
      if (r.sortOrder !== i) await tx.update(serviceMaster).set({ sortOrder: i }).where(eq(serviceMaster.id, r.id));
    }
    await logPlatformActivity(tx, ctx, null, {
      action: "update",
      entityType: "service_master",
      entityId: id,
      summary: `Moved service ${svc.name} to position ${to + 1}`,
      before: { position: from + 1 },
      after: { position: to + 1 },
    });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: undefined };
}

/**
 * The category switch: on makes its inactive services active, off makes its active services
 * inactive. Upcoming services stay upcoming. Garages keep the services they already offer.
 */
export async function setCategoryActive(categoryId: string, active: boolean): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  if (!UUID_RE.test(categoryId)) return { ok: false, message: "This category no longer exists." };
  const outcome = await db.transaction(async (tx) => {
    await lockMaster(tx, "service_master");
    const [cat] = await tx.select({ name: serviceCategory.name }).from(serviceCategory).where(eq(serviceCategory.id, categoryId));
    if (!cat) return "This category no longer exists.";
    const changed = await tx
      .update(serviceMaster)
      .set({ status: active ? "active" : "inactive", updatedAt: sql`now()` })
      .where(and(eq(serviceMaster.categoryId, categoryId), eq(serviceMaster.status, active ? "inactive" : "active")))
      .returning({ id: serviceMaster.id });
    if (changed.length === 0) return { name: cat.name, n: 0 };
    await logPlatformActivity(tx, ctx, null, {
      action: "update",
      entityType: "service_category",
      entityId: categoryId,
      summary: `${active ? "Turned on" : "Turned off"} ${plural(changed.length, "service")} in ${cat.name}`,
      after: { status: active ? "active" : "inactive", services: changed.map((r) => r.id) },
    });
    return { name: cat.name, n: changed.length };
  });
  if (typeof outcome === "string") return { ok: false, message: outcome };
  return {
    ok: true,
    data: undefined,
    message: outcome.n ? `${outcome.name}: ${plural(outcome.n, "service")} ${active ? "active" : "inactive"}.` : `${outcome.name} has no services to change.`,
  };
}

/**
 * Back to "every active service": remove a plan's own service list, so it follows Service Master
 * again (services added later are included automatically).
 */
export async function offerAllServicesOnPlan(planId: string): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("plans", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  if (!UUID_RE.test(planId)) return { ok: false, message: "This plan no longer exists." };
  const name = await db.transaction(async (tx) => {
    const [p] = await tx.select({ name: plan.name }).from(plan).where(eq(plan.id, planId)).for("update");
    if (!p) return null;
    const removed = await tx.delete(planService).where(eq(planService.planId, planId)).returning({ serviceId: planService.serviceId });
    if (removed.length) {
      await logPlatformActivity(tx, ctx, null, {
        action: "update",
        entityType: "plan_service",
        entityId: planId,
        summary: `The ${p.name} plan offers every active service again`,
        before: { planId, services: removed.length },
        after: { planId, list: "all active services" },
      });
    }
    return p.name;
  });
  if (!name) return { ok: false, message: "This plan no longer exists." };
  return { ok: true, data: undefined, message: `${name} offers every active service in Service Master.` };
}

/** One cell of the plan matrix: a plan offers the master service by default, or not. */
export async function setPlanService(serviceId: string, planId: string, enabled: boolean): Promise<ActionResult> {
  let ctx;
  try {
    // Plans → Plan Services: what a plan includes is a Super Admin decision, like Plan Access.
    ctx = await assertPlatform("plans", { superAdmin: true });
  } catch (err) {
    return refused(err);
  }
  if (!UUID_RE.test(serviceId) || !UUID_RE.test(planId)) return { ok: false, message: "This plan or service no longer exists." };
  const outcome = await db.transaction(async (tx) => {
    const [svc] = await tx.select({ name: serviceMaster.name }).from(serviceMaster).where(eq(serviceMaster.id, serviceId));
    const [p] = await tx.select({ name: plan.name }).from(plan).where(eq(plan.id, planId)).for("update");
    if (!svc || !p) return "This plan or service no longer exists.";
    const listed = await tx.select({ serviceId: planService.serviceId }).from(planService).where(eq(planService.planId, planId));

    // No list: the plan offers every active Service Master service (servicesForPlan).
    if (listed.length === 0) {
      if (enabled) return null; // already included
      const active = await tx.select({ id: serviceMaster.id }).from(serviceMaster).where(eq(serviceMaster.status, "active"));
      const keep = active.filter((a) => a.id !== serviceId);
      if (keep.length === 0) return "A plan needs at least one service.";
      await tx.insert(planService).values(keep.map((a) => ({ planId, serviceId: a.id }))).onConflictDoNothing();
      await logPlatformActivity(tx, ctx, null, {
        action: "update",
        entityType: "plan_service",
        entityId: serviceId,
        summary: `Gave the ${p.name} plan its own service list: every active service except ${svc.name}`,
        before: { planId, list: "all active services" },
        after: { planId, services: keep.length },
      });
      return null;
    }

    if (!enabled && listed.length === 1 && listed[0]!.serviceId === serviceId) {
      return `${svc.name} is the only service on the ${p.name} plan. A plan needs at least one; use All Services to offer every service instead.`;
    }
    const changed = enabled
      ? await tx.insert(planService).values({ planId, serviceId }).onConflictDoNothing().returning({ planId: planService.planId })
      : await tx
          .delete(planService)
          .where(and(eq(planService.planId, planId), eq(planService.serviceId, serviceId)))
          .returning({ planId: planService.planId });
    if (changed.length === 0) return null;
    await logPlatformActivity(tx, ctx, null, {
      action: "update",
      entityType: "plan_service",
      entityId: serviceId,
      summary: `${enabled ? "Added" : "Removed"} ${svc.name} ${enabled ? "to" : "from"} the ${p.name} plan`,
      before: { planId, offered: !enabled },
      after: { planId, offered: enabled },
    });
    return null;
  });
  if (outcome) return { ok: false, message: outcome };
  return { ok: true, data: undefined };
}

/**
 * Put the selected garages' price and/or time for one service back to the master default.
 * Writes only garage_service rows of the garages named, and logs one entry in each garage's trail.
 */
export async function resetGarageOverrides(input: BulkResetInput): Promise<ActionResult<{ garages: number }>> {
  let ctx;
  try {
    ctx = await assertPlatform("service_master");
  } catch (err) {
    return refused(err);
  }
  const parsed = bulkResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the selection." };
  const { serviceId, fields } = parsed.data;
  const garageIds = [...new Set(parsed.data.garageIds)];
  const resetPrice = fields.includes("price");
  const resetMinutes = fields.includes("minutes");

  const outcome = await db.transaction(async (tx) => {
    const [master] = await tx
      .select({ name: serviceMaster.name, price: serviceMaster.defaultPrice, minutes: serviceMaster.defaultMinutes })
      .from(serviceMaster)
      .where(eq(serviceMaster.id, serviceId))
      .for("share");
    if (!master) return "This service no longer exists.";
    const before = await tx
      .select({ id: garageService.id, garageId: garageService.garageId, branchId: garageService.branchId, price: garageService.price, minutes: garageService.minutes, priceIncludesTax: garageService.priceIncludesTax })
      .from(garageService)
      .innerJoin(garage, eq(garage.id, garageService.garageId))
      .where(and(eq(garageService.serviceMasterId, serviceId), inArray(garageService.garageId, garageIds), sql`${garage.deletedAt} is null`))
      .for("update", { of: garageService });
    const stale = before.filter(
      (r) => (resetPrice && (r.price !== master.price || r.priceIncludesTax)) || (resetMinutes && r.minutes !== master.minutes),
    );
    if (stale.length === 0) return { garages: 0 };

    const set = {
      ...(resetPrice ? { price: master.price, priceIncludesTax: false } : {}),
      ...(resetMinutes ? { minutes: master.minutes } : {}),
    };
    await tx.update(garageService).set(set).where(inArray(garageService.id, stale.map((r) => r.id)));

    const byGarage = new Map<string, typeof stale>();
    for (const r of stale) byGarage.set(r.garageId, [...(byGarage.get(r.garageId) ?? []), r]);
    const what = [resetPrice && `price ${formatINR(master.price / 100)}`, resetMinutes && `time ${master.minutes} min`].filter(Boolean).join(" and ");
    for (const [garageId, rows] of byGarage) {
      await logPlatformActivity(tx, ctx, garageId, {
        action: "update",
        entityType: "garage_service",
        entityId: rows[0]!.id,
        summary: `CarVolf reset ${master.name} to the master ${what}`,
        before: rows.map((r) => ({ id: r.id, branchId: r.branchId, price: r.price, minutes: r.minutes, priceIncludesTax: r.priceIncludesTax })),
        after: set,
      });
    }
    return { garages: byGarage.size };
  });
  if (typeof outcome === "string") return { ok: false, message: outcome };
  return {
    ok: true,
    data: outcome,
    message: outcome.garages ? `Reset ${plural(outcome.garages, "garage")} to the master default.` : "The selected garages already match the master.",
  };
}
