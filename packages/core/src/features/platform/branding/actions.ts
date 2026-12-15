"use server";

import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "../../../server/db";
import { platformSetting } from "@bms-carvolf/database/schema";
import { assertPlatform, ForbiddenError } from "../../../server/auth/session";
import { logPlatformActivity } from "../../../server/platform-audit";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { BRANDING_KEY, BRANDING_TAG, brandingSchema, readBranding, type BrandingInput } from "./schemas";

export async function saveBranding(input: BrandingInput): Promise<ActionResult> {
  let ctx;
  try {
    ctx = await assertPlatform("branding");
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  const parsed = brandingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const next = parsed.data;

  await db.transaction(async (tx) => {
    const [row] = await tx.select({ value: platformSetting.value }).from(platformSetting).where(eq(platformSetting.key, BRANDING_KEY)).for("update");
    const before = row ? readBranding(row.value) : null;
    await tx
      .insert(platformSetting)
      .values({ key: BRANDING_KEY, value: next, updatedBy: ctx.user.id, updatedAt: new Date() })
      .onConflictDoUpdate({ target: platformSetting.key, set: { value: next, updatedBy: ctx.user.id, updatedAt: new Date() } });
    await logPlatformActivity(tx, ctx, null, { action: "update", entityType: "platform_setting", entityId: BRANDING_KEY, summary: "Updated the Powered by CarVolf seal", before, after: next });
  });
  updateTag(BRANDING_TAG);
  return { ok: true, data: undefined, message: "Branding saved." };
}
