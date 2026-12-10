"use server";

import { eq } from "drizzle-orm";
import { db } from "../../../server/db";
import { garage, garageSetting } from "@bms-carvolf/database/schema";
import { limitByIp, tooManyMessage } from "../../../server/rate-limit";
import type { ActionResult } from "../../../lib/action";
import { validUnsubscribe } from "../../../server/email/unsubscribe";
import { MARKETING_KEY } from "./service";

/** Public: stop CarVolf's offers to a garage, from the signed link in an offer email. */
export async function unsubscribeGarage(garageId: string, signature: string): Promise<ActionResult> {
  const byIp = await limitByIp("unsubscribe", { max: 20, windowSec: 15 * 60 });
  if (!byIp.allowed) return { ok: false, message: tooManyMessage(byIp.retryAfter, "tries") };
  if (!/^[0-9a-f-]{36}$/i.test(garageId) || !validUnsubscribe(garageId, signature)) return { ok: false, message: "This unsubscribe link isn't valid." };
  const [g] = await db.select({ id: garage.id }).from(garage).where(eq(garage.id, garageId));
  if (!g) return { ok: false, message: "This unsubscribe link isn't valid." };
  const value = { optOut: true, at: new Date().toISOString() };
  await db
    .insert(garageSetting)
    .values({ garageId, key: MARKETING_KEY, value })
    .onConflictDoUpdate({ target: [garageSetting.garageId, garageSetting.key], set: { value, updatedAt: new Date() } });
  return { ok: true, data: undefined, message: "Unsubscribed." };
}
