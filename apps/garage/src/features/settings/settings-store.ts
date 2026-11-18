import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { garageSetting } from "@/server/db/schema";
import type { DbOrTx } from "@/server/db/types";
import { parseAlertSettings, parseDocumentSettings, type AlertSettings, type DocumentSettings } from "./settings-schemas";

/*
 * Read access to garage_setting rows for any phase (estimates read estimateValidityDays,
 * gate passes read gatePassOtpMinutes, notifications read alerts). Always returns a full,
 * typed object: missing rows and fields fall back to the defaults in settings-schemas.ts.
 */

export const SETTING_KEYS = { documents: "documents", alerts: "alerts" } as const;
export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];

async function readSetting(garageId: string, key: SettingKey, tx: DbOrTx = db): Promise<unknown> {
  const [row] = await tx
    .select({ value: garageSetting.value })
    .from(garageSetting)
    .where(and(eq(garageSetting.garageId, garageId), eq(garageSetting.key, key)));
  return row?.value;
}

export async function getDocumentSettings(garageId: string, tx?: DbOrTx): Promise<DocumentSettings> {
  return parseDocumentSettings(await readSetting(garageId, SETTING_KEYS.documents, tx));
}

export async function getAlertSettings(garageId: string, tx?: DbOrTx): Promise<AlertSettings> {
  return parseAlertSettings(await readSetting(garageId, SETTING_KEYS.alerts, tx));
}

/** Upsert inside the caller's transaction. */
export async function writeSetting(tx: DbOrTx, garageId: string, key: SettingKey, value: unknown, userId: string) {
  await tx
    .insert(garageSetting)
    .values({ garageId, key, value, updatedBy: userId })
    .onConflictDoUpdate({ target: [garageSetting.garageId, garageSetting.key], set: { value, updatedBy: userId, updatedAt: new Date() } });
}
