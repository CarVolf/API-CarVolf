import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { garage } from "@/server/db/schema";
import type { Tx } from "@/server/db/types";
import { logPlatformActivity } from "@/server/platform-audit";
import type { PlatformContext } from "@/server/auth/session";
import { garageStatusFor } from "@/features/subscription/rules";
import { liveSubscription } from "@/features/subscription/usage";
import { garageStatus } from "@/config/status";

/*
 * Garage lifecycle changes made by the console, in the caller's transaction with the audit row.
 * requireGarage / assertGarage only let "trial" and "active" garages in, so inactive and
 * suspended garages are blocked everywhere in the garage app.
 */

export class GarageStatusError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GarageStatusError";
  }
}

async function lock(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: garage.id, name: garage.name, code: garage.code, status: garage.status })
    .from(garage)
    .where(and(eq(garage.id, id), isNull(garage.deletedAt)))
    .for("update");
  if (!row) throw new GarageStatusError("This garage no longer exists.");
  return row;
}

/** Pending → trial or active, matching the live subscription. */
export async function approvePendingGarage(tx: Tx, ctx: PlatformContext, id: string): Promise<{ name: string; status: "trial" | "active" }> {
  const g = await lock(tx, id);
  if (g.status !== "pending") throw new GarageStatusError(`${g.name} isn't waiting for approval.`);
  const next = garageStatusFor(await liveSubscription(tx, id));
  await tx.update(garage).set({ status: next, approvedAt: new Date(), approvedBy: ctx.user.id }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "approve",
    entityType: "garage",
    entityId: id,
    summary: `Approved ${g.name} (${g.code})`,
    before: { status: g.status },
    after: { status: next },
  });
  return { name: g.name, status: next };
}

/** Activate (back to trial/active), deactivate or suspend. A reason is required to block a garage. */
export async function changeGarageStatus(
  tx: Tx,
  ctx: PlatformContext,
  id: string,
  status: "active" | "inactive" | "suspended",
  reason?: string,
): Promise<{ name: string; status: string }> {
  if (status !== "active" && !reason) throw new GarageStatusError("Enter a reason.");
  const g = await lock(tx, id);
  if (g.status === "pending") throw new GarageStatusError(`${g.name} is waiting for approval. Approve it first.`);
  const already = status === "active" ? g.status === "trial" || g.status === "active" : g.status === status;
  if (already) throw new GarageStatusError(`${g.name} is already ${garageStatus[g.status].label.toLowerCase()}.`);
  const next = status === "active" ? garageStatusFor(await liveSubscription(tx, id)) : status;
  await tx.update(garage).set({ status: next }).where(eq(garage.id, id));
  await logPlatformActivity(tx, ctx, id, {
    action: "status_change",
    entityType: "garage",
    entityId: id,
    summary: `${status === "active" ? "Activated" : status === "inactive" ? "Deactivated" : "Suspended"} ${g.name}${reason ? `: ${reason}` : ""}`,
    before: { status: g.status },
    after: { status: next, reason: reason ?? null },
  });
  return { name: g.name, status: next };
}
