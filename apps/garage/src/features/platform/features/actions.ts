"use server";

import { db } from "@/server/db";
import { assertPlatform, ForbiddenError } from "@/server/auth/session";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action";
import { moduleDef } from "@/config/modules";
import { overrideSchema, resetSchema, type OverrideInput, type ResetInput } from "./schemas";
import { FeatureError, resetModuleOverride, setModuleOverride } from "./service";

function refused(err: unknown): ActionResult<never> {
  if (err instanceof ForbiddenError || err instanceof FeatureError) return { ok: false, message: err.message };
  throw err;
}

export async function setModuleOverrideAction(input: OverrideInput): Promise<ActionResult> {
  try {
    const ctx = await assertPlatform("features");
    const parsed = overrideSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the reason.", fieldErrors: fieldErrorsFrom(parsed.error) };
    await db.transaction((tx) => setModuleOverride(tx, ctx, parsed.data));
    const label = moduleDef(parsed.data.moduleKey).label;
    return { ok: true, data: undefined, message: `${label} turned ${parsed.data.enabled ? "on" : "off"}. Signed-in staff see it within a minute.` };
  } catch (err) {
    return refused(err);
  }
}

export async function resetModuleOverrideAction(input: ResetInput): Promise<ActionResult> {
  try {
    const ctx = await assertPlatform("features");
    const parsed = resetSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Unknown module." };
    const changed = await db.transaction((tx) => resetModuleOverride(tx, ctx, parsed.data));
    const label = moduleDef(parsed.data.moduleKey).label;
    return { ok: true, data: undefined, message: changed ? `${label} follows the plan again.` : `${label} already follows the plan.` };
  } catch (err) {
    return refused(err);
  }
}
