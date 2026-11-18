import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { platformSetting, user } from "@/server/db/schema";
import { requirePlatform } from "@/server/auth/session";
import { BRANDING_KEY, BRANDING_TAG, readBranding, type BrandingSettings } from "./schemas";

/**
 * Seal settings for garage documents and public pages. Public, platform-wide data: cached
 * across requests and expired by tag when the console saves.
 */
export async function getBrandingSettings(): Promise<BrandingSettings> {
  "use cache";
  cacheLife("days");
  cacheTag(BRANDING_TAG);
  const [row] = await db.select({ value: platformSetting.value }).from(platformSetting).where(eq(platformSetting.key, BRANDING_KEY));
  return readBranding(row?.value);
}

/** Console view: the settings plus who changed them last. */
export async function brandingForConsole(): Promise<{ settings: BrandingSettings; updatedAt: Date | null; updatedBy: string | null }> {
  await requirePlatform("branding");
  const [row] = await db
    .select({ value: platformSetting.value, updatedAt: platformSetting.updatedAt, updatedBy: user.name })
    .from(platformSetting)
    .leftJoin(user, eq(user.id, platformSetting.updatedBy))
    .where(eq(platformSetting.key, BRANDING_KEY));
  return { settings: readBranding(row?.value), updatedAt: row?.updatedAt ?? null, updatedBy: row?.updatedBy ?? null };
}
