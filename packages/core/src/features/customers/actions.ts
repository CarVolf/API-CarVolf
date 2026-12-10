"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../../server/db";
import { customer, job } from "@bms-carvolf/database/schema";
import { allocateNumber } from "../../server/db/sequence";
import { logActivity } from "../../server/audit";
import { assertCan, ForbiddenError } from "../../server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "../../lib/action";
import { customerSchema, type CustomerInput } from "./schemas";
import { findCustomersByPhone } from "./queries";
import { isUuid, GONE_RESULT } from "../../lib/validation";

/**
 * Reference pattern for module actions:
 *  1. assertCan(module, right) first: the action is its own security check;
 *  2. parse with the shared Zod schema (never trust client validation);
 *  3. one transaction for the change, the document number and the audit entry;
 *  4. return ActionResult; the client refreshes and toasts.
 */

type Duplicate = { duplicates: { id: string; name: string; code: string }[] };

function forbidden(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError) return { ok: false, message: err.message };
  throw err;
}

const OPEN_STAGES = ["checked_in", "inspection", "estimate", "in_service", "quality_check", "ready_for_delivery"] as const;

function toRow(v: ReturnType<typeof customerSchema.parse>) {
  return {
    name: v.name,
    phone: v.phone,
    whatsapp: v.whatsapp ?? v.phone,
    email: v.email ?? null,
    type: v.type,
    companyName: v.type === "individual" ? null : (v.companyName ?? null),
    gstin: v.gstin ?? null,
    dateOfBirth: v.dateOfBirth ?? null,
    gender: v.gender ?? null,
    addressLine1: v.addressLine1 ?? null,
    addressLine2: v.addressLine2 ?? null,
    stateId: v.stateId ?? null,
    cityId: v.cityId ?? null,
    pincode: v.pincode ?? null,
    preferredChannel: v.preferredChannel,
    tags: v.tags,
    notes: v.notes ?? null,
  };
}

export async function createCustomer(input: CustomerInput): Promise<ActionResult<{ id: string; code: string } | Duplicate>> {
  let ctx;
  try {
    ctx = await assertCan("customers", "create");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;

  if (!v.allowDuplicatePhone) {
    const duplicates = await findCustomersByPhone(ctx.garage.id, v.phone);
    if (duplicates.length) return { ok: true, data: { duplicates } };
  }

  const created = await db.transaction(async (tx) => {
    const code = await allocateNumber(tx, { garageId: ctx.garage.id, garageCode: ctx.garage.code, kind: "customer" });
    const [row] = await tx
      .insert(customer)
      .values({ garageId: ctx.garage.id, code, createdBy: ctx.user.id, ...toRow(v) })
      .returning({ id: customer.id, code: customer.code });
    await logActivity(tx, ctx, { action: "create", entityType: "customer", entityId: row!.id, summary: `Added customer ${v.name} (${code})` });
    return row!;
  });
  return { ok: true, data: created, message: `${v.name} added as ${created.code}.` };
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<ActionResult<{ id: string } | Duplicate>> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("customers", "edit");
  } catch (err) {
    return forbidden(err);
  }
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const v = parsed.data;

  const [before] = await db
    .select()
    .from(customer)
    .where(and(eq(customer.id, id), eq(customer.garageId, ctx.garage.id), isNull(customer.deletedAt)));
  if (!before) return { ok: false, message: "This customer no longer exists." };

  if (!v.allowDuplicatePhone && v.phone !== before.phone) {
    const duplicates = await findCustomersByPhone(ctx.garage.id, v.phone, id);
    if (duplicates.length) return { ok: true, data: { duplicates } };
  }

  const next = toRow(v);
  await db.transaction(async (tx) => {
    await tx.update(customer).set(next).where(and(eq(customer.id, id), eq(customer.garageId, ctx.garage.id)));
    const changed = Object.fromEntries(
      Object.entries(next).filter(([k, val]) => JSON.stringify(val) !== JSON.stringify(before[k as keyof typeof before])),
    );
    const prev = Object.fromEntries(Object.keys(changed).map((k) => [k, before[k as keyof typeof before]]));
    await logActivity(tx, ctx, { action: "update", entityType: "customer", entityId: id, summary: `Updated ${v.name}`, before: prev, after: changed });
  });
  return { ok: true, data: { id }, message: "Customer updated." };
}

/** Archive (soft delete). Blocked while the customer has a vehicle in the workshop. */
export async function archiveCustomer(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return GONE_RESULT;
  let ctx;
  try {
    ctx = await assertCan("customers", "delete");
  } catch (err) {
    return forbidden(err);
  }
  const [open] = await db
    .select({ id: job.id })
    .from(job)
    .where(and(eq(job.garageId, ctx.garage.id), eq(job.customerId, id), inArray(job.stage, [...OPEN_STAGES])))
    .limit(1);
  if (open) return { ok: false, message: "This customer has a vehicle in the workshop. Close the job first." };

  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(customer)
      .set({ deletedAt: new Date() })
      .where(and(eq(customer.id, id), eq(customer.garageId, ctx.garage.id), isNull(customer.deletedAt)))
      .returning({ name: customer.name, code: customer.code });
    if (row) await logActivity(tx, ctx, { action: "archive", entityType: "customer", entityId: id, summary: `Archived ${row.name} (${row.code})` });
    return row;
  });
  if (!result) return { ok: false, message: "This customer no longer exists." };
  return { ok: true, data: undefined, message: `${result.name} archived.` };
}
