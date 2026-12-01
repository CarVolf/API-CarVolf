"use server";

import { cookies } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { garage } from "@bms-carvolf/database/schema";
import { assertPlatform, BRANCH_COOKIE, ForbiddenError, getContext, SUPPORT_COOKIE } from "@/server/auth/session";
import { logPlatformActivity } from "@/server/platform-audit";
import type { ActionResult } from "@/lib/action";

/** Flipped once the garage app accepts a support hand-over from the console. */
const SUPPORT_HANDOVER_READY = false;

// Session-length: support mode ends when the browser closes, and on Exit.
const COOKIE = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

/**
 * Open Garage: a Super Admin works inside one garage with its Garage Admin rights, using the
 * garage's own screens. Every change is logged with "(CarVolf Support)" as the actor.
 */
export async function openGarageAsSupport(garageId: string): Promise<ActionResult<{ href: string }>> {
  let ctx;
  try {
    ctx = await assertPlatform("garages", { superAdmin: true });
  } catch (err) {
    if (err instanceof ForbiddenError) return { ok: false, message: err.message };
    throw err;
  }
  if (!/^[0-9a-f-]{36}$/i.test(garageId)) return { ok: false, message: "This garage no longer exists." };
  // This repository has no garage screens. Until the support hand-over to the garage app is built
  // (README → Support mode), Open Garage is refused here instead of landing on a missing page.
  if (!SUPPORT_HANDOVER_READY) return { ok: false, message: "Open Garage isn't available in this console yet. Use the console deployed from CVBMS-Garage." };
  const [g] = await db.select({ id: garage.id, name: garage.name, code: garage.code }).from(garage).where(and(eq(garage.id, garageId), isNull(garage.deletedAt)));
  if (!g) return { ok: false, message: "This garage no longer exists." };
  await logPlatformActivity(db, ctx, g.id, { action: "update", entityType: "garage", entityId: g.id, summary: `Opened ${g.name} (${g.code}) in support mode` });
  const store = await cookies();
  store.set(SUPPORT_COOKIE, g.id, COOKIE);
  store.delete(BRANCH_COOKIE);
  return { ok: true, data: { href: "/" }, message: `Working in ${g.name} as CarVolf support.` };
}

/** Leave support mode and go back to that garage's console page. */
export async function exitGarageSupport(): Promise<ActionResult<{ href: string }>> {
  const ctx = await getContext();
  const store = await cookies();
  store.delete(SUPPORT_COOKIE);
  store.delete(BRANCH_COOKIE);
  if (ctx?.support && ctx.garage && ctx.platform) {
    await logPlatformActivity(db, ctx as Parameters<typeof logPlatformActivity>[1], ctx.garage.id, {
      action: "update",
      entityType: "garage",
      entityId: ctx.garage.id,
      summary: `Left support mode in ${ctx.garage.name} (${ctx.garage.code})`,
    });
    return { ok: true, data: { href: `/admin/garages/${ctx.garage.id}` } };
  }
  return { ok: true, data: { href: "/admin/garages" } };
}
