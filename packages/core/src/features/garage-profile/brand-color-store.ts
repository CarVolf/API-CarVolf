import "server-only";
import { eq, sql } from "drizzle-orm";
import { garage } from "@bms-carvolf/database/schema";
import type { DbOrTx } from "../../server/db/types";
import { BRAND_COLOR_SUBSCRIPTION_STATUS, effectiveBrandColor } from "./brand-color";

/**
 * The garage's saved brand colour and whether it has an `active` subscription, in one statement.
 * garage_subscription_live_uq allows one live row per garage, so `exists` is exact.
 */
export async function readBrandColor(tx: DbOrTx, garageId: string): Promise<{ saved: string | null; active: boolean; effective: string | null }> {
  const [row] = await tx
    .select({
      saved: garage.brandColor,
      // Outer column written in full: Drizzle drops the table name in a single-table select.
      active: sql<boolean>`exists (select 1 from garage_subscription gs where gs.garage_id = "garage"."id" and gs.status = ${BRAND_COLOR_SUBSCRIPTION_STATUS})`,
    })
    .from(garage)
    .where(eq(garage.id, garageId));
  if (!row) return { saved: null, active: false, effective: null };
  const status = row.active ? BRAND_COLOR_SUBSCRIPTION_STATUS : null;
  return { saved: row.saved, active: row.active, effective: effectiveBrandColor(row.saved, status) };
}
