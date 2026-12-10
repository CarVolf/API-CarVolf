import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../server/db";
import { garageChangeRequest } from "@bms-carvolf/database/schema";
import { logActivity } from "../../server/audit";
import type { DbOrTx } from "../../server/db/types";
import type { GarageContext } from "../../server/auth/session";

/*
 * Business details that need CarVolf approval (garage name, registered address, garage GSTIN,
 * branch GSTIN) are never written to the record directly. The garage files a
 * garage_change_request; the platform console applies it on approval.
 */

export type ChangeEntity = "garage" | "branch";
export type PendingChange = { id: string; field: string; requestedValue: unknown; createdAt: Date };

export async function pendingChanges(garageId: string, entityType: ChangeEntity, entityIds: string[]): Promise<Record<string, Record<string, PendingChange>>> {
  if (entityIds.length === 0) return {};
  const rows = await db
    .select({
      id: garageChangeRequest.id,
      entityId: garageChangeRequest.entityId,
      field: garageChangeRequest.field,
      requestedValue: garageChangeRequest.requestedValue,
      createdAt: garageChangeRequest.createdAt,
    })
    .from(garageChangeRequest)
    .where(
      and(
        eq(garageChangeRequest.garageId, garageId),
        eq(garageChangeRequest.entityType, entityType),
        inArray(garageChangeRequest.entityId, entityIds),
        eq(garageChangeRequest.status, "pending"),
      ),
    )
    .orderBy(desc(garageChangeRequest.createdAt));
  const out: Record<string, Record<string, PendingChange>> = {};
  for (const r of rows) {
    const byField = (out[r.entityId] ??= {});
    byField[r.field] ??= { id: r.id, field: r.field, requestedValue: r.requestedValue, createdAt: r.createdAt };
  }
  return out;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Thrown inside the transaction so the whole save rolls back; catch it outside. */
export class PendingChangeError extends Error {
  constructor(
    readonly field: string,
    label: string,
  ) {
    super(`A ${label} change is already waiting for CarVolf approval.`);
    this.name = "PendingChangeError";
  }
}

/**
 * File a change request inside the caller's transaction. Returns "unchanged" when the value is
 * the same as today (or as the request already waiting); throws PendingChangeError when a
 * different request for the field is already waiting.
 */
export async function fileChangeRequest(
  tx: DbOrTx,
  ctx: GarageContext,
  req: { entityType: ChangeEntity; entityId: string; field: string; label: string; currentValue: unknown; requestedValue: unknown },
): Promise<"filed" | "unchanged"> {
  if (same(req.currentValue, req.requestedValue)) return "unchanged";
  const [existing] = await tx
    .select({ id: garageChangeRequest.id, requestedValue: garageChangeRequest.requestedValue })
    .from(garageChangeRequest)
    .where(
      and(
        eq(garageChangeRequest.garageId, ctx.garage.id),
        eq(garageChangeRequest.entityType, req.entityType),
        eq(garageChangeRequest.entityId, req.entityId),
        eq(garageChangeRequest.field, req.field),
        eq(garageChangeRequest.status, "pending"),
      ),
    )
    .limit(1);
  if (existing) {
    if (same(existing.requestedValue, req.requestedValue)) return "unchanged";
    throw new PendingChangeError(req.field, req.label);
  }

  const [row] = await tx
    .insert(garageChangeRequest)
    .values({
      garageId: ctx.garage.id,
      entityType: req.entityType,
      entityId: req.entityId,
      field: req.field,
      currentValue: req.currentValue ?? null,
      requestedValue: req.requestedValue ?? null,
      status: "pending",
      requestedBy: ctx.user.id,
    })
    .returning({ id: garageChangeRequest.id });
  await logActivity(tx, ctx, {
    action: "create",
    entityType: "garage_change_request",
    entityId: row!.id,
    summary: `Requested ${req.label} change for CarVolf approval`,
    before: { [req.field]: req.currentValue ?? null },
    after: { [req.field]: req.requestedValue ?? null },
  });
  return "filed";
}
