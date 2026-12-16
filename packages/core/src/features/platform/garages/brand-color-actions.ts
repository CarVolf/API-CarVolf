"use server";

import { and, eq, isNull } from "drizzle-orm";
import { garage } from "@bms-carvolf/database/schema";
import { db } from "../../../server/db";
import { assertPlatform, ForbiddenError } from "../../../server/auth/session";
import { logPlatformActivity } from "../../../server/platform-audit";
import { fieldErrorsFrom, type ActionResult } from "../../../lib/action";
import { brandColorInputSchema, brandColorRefusal, type BrandColorInput } from "../../garage-profile/brand-color";
import { readBrandColor } from "../../garage-profile/brand-color-store";

const UUID = /^[0-9a-f-]{36}$/i;
const GONE = "This garage no longer exists.";

/**
 * A garage's brand colour for the staff app (GET /api/v1/me → garage.brandColor). Super Admin only:
 * the garage cannot set its own (rbac-permission-matrix §3). A colour needs the garage's subscription
 * to be `active`; going back to the default is always allowed. Logged in the garage's history.
 */
export async function setGarageBrandColor(id: string, input: BrandColorInput): Promise<ActionResult<{ brandColor: string | null }>> {
  let ctx;
  try {
    ctx = await assertPlatform("garages", { superAdmin: true });
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!UUID.test(id)) return { ok: false, message: GONE };
  const parsed = brandColorInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error) };
  const next = parsed.data.brandColor;

  return db.transaction(async (tx) => {
    // Lock the row so two saves can't interleave between the subscription check and the write.
    const [row] = await tx
      .select({ id: garage.id })
      .from(garage)
      .where(and(eq(garage.id, id), isNull(garage.deletedAt)))
      .for("update");
    if (!row) return { ok: false, message: GONE };
    const current = await readBrandColor(tx, id);
    const refusal = brandColorRefusal(next, current.active);
    if (refusal) return { ok: false, message: refusal, fieldErrors: { brandColor: [refusal] } };
    if (current.saved !== next) {
      await tx.update(garage).set({ brandColor: next }).where(eq(garage.id, id));
      await logPlatformActivity(tx, ctx, id, {
        action: "update",
        entityType: "garage",
        entityId: id,
        summary: next ? `Set brand colour to ${next}` : "Reset brand colour to default",
        before: { brandColor: current.saved },
        after: { brandColor: next },
      });
    }
    return { ok: true, data: { brandColor: next }, message: next ? "Brand colour saved." : "Brand colour reset to default." };
  });
}
