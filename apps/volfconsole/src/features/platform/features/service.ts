import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { garage, garageModuleOverride } from "@/server/db/schema";
import type { Tx } from "@/server/db/types";
import { logPlatformActivity } from "@/server/platform-audit";
import type { PlatformContext } from "@/server/auth/session";
import { moduleDef, type ModuleKey } from "@/config/modules";

/*
 * Per-garage module overrides. Each change locks the garage row so two admins editing the same
 * garage apply in order, and writes the garage's activity trail in the same transaction.
 * Sessions cache access for up to 60 s, so a change reaches signed-in staff on their next
 * request after that.
 */

export type PlatformActor = Pick<PlatformContext, "user" | "platform">;

export class FeatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeatureError";
  }
}

async function lockGarage(tx: Tx, garageId: string) {
  const [g] = await tx.select({ id: garage.id, name: garage.name }).from(garage).where(and(eq(garage.id, garageId), isNull(garage.deletedAt))).for("update");
  if (!g) throw new FeatureError("This garage no longer exists.");
  return g;
}

async function currentOverride(tx: Tx, garageId: string, key: ModuleKey) {
  const [row] = await tx
    .select({ enabled: garageModuleOverride.enabled, reason: garageModuleOverride.reason })
    .from(garageModuleOverride)
    .where(and(eq(garageModuleOverride.garageId, garageId), eq(garageModuleOverride.moduleKey, key)));
  return row ?? null;
}

const stateLabel = (o: { enabled: boolean } | null) => (o ? (o.enabled ? "on" : "off") : "plan default");

export async function setModuleOverride(tx: Tx, actor: PlatformActor, input: { garageId: string; moduleKey: ModuleKey; enabled: boolean; reason: string }) {
  const g = await lockGarage(tx, input.garageId);
  const before = await currentOverride(tx, input.garageId, input.moduleKey);
  const now = new Date();
  await tx
    .insert(garageModuleOverride)
    .values({ garageId: input.garageId, moduleKey: input.moduleKey, enabled: input.enabled, reason: input.reason, updatedBy: actor.user.id, updatedAt: now })
    .onConflictDoUpdate({
      target: [garageModuleOverride.garageId, garageModuleOverride.moduleKey],
      set: { enabled: input.enabled, reason: input.reason, updatedBy: actor.user.id, updatedAt: now },
    });
  const label = moduleDef(input.moduleKey).label;
  await logPlatformActivity(tx, actor as PlatformContext, input.garageId, {
    action: "update",
    entityType: "garage_module_override",
    entityId: input.garageId,
    summary: `CarVolf turned ${label} ${input.enabled ? "on" : "off"} for ${g.name}: ${input.reason}`,
    before: { module: input.moduleKey, override: stateLabel(before), reason: before?.reason ?? null },
    after: { module: input.moduleKey, override: stateLabel(input), reason: input.reason },
  });
}

/** "Reset to plan": remove the override so the plan decides again. */
export async function resetModuleOverride(tx: Tx, actor: PlatformActor, input: { garageId: string; moduleKey: ModuleKey }) {
  const g = await lockGarage(tx, input.garageId);
  const deleted = await tx
    .delete(garageModuleOverride)
    .where(and(eq(garageModuleOverride.garageId, input.garageId), eq(garageModuleOverride.moduleKey, input.moduleKey)))
    .returning({ enabled: garageModuleOverride.enabled, reason: garageModuleOverride.reason });
  const before = deleted[0];
  if (!before) return false;
  const label = moduleDef(input.moduleKey).label;
  await logPlatformActivity(tx, actor as PlatformContext, input.garageId, {
    action: "delete",
    entityType: "garage_module_override",
    entityId: input.garageId,
    summary: `CarVolf reset ${label} to the plan default for ${g.name}`,
    before: { module: input.moduleKey, override: stateLabel(before), reason: before.reason },
    after: { module: input.moduleKey, override: "plan default" },
  });
  return true;
}
