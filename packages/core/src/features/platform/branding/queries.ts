import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../../server/db";
import { branch, city, garage, platformSetting, state, user } from "@bms-carvolf/database/schema";
import { requirePlatform } from "../../../server/auth/session";
import { BRANDING_KEY, BRANDING_TAG, readBranding, type BrandingSettings } from "./schemas";
import { BRAND_ASSETS_KEY, BRAND_ASSETS_TAG, readBrandAssets, type BrandAssets } from "./assets";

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

/** Brand assets (logos and garage defaults). Public, platform-wide; cached and expired by tag. */
export async function getBrandAssets(): Promise<BrandAssets> {
  "use cache";
  cacheLife("days");
  cacheTag(BRAND_ASSETS_TAG);
  const [row] = await db.select({ value: platformSetting.value }).from(platformSetting).where(eq(platformSetting.key, BRAND_ASSETS_KEY));
  return readBrandAssets(row?.value);
}

/** The garage the Branding preview shows: CarVolf's own garage (code CARVOLF). */
export const PREVIEW_GARAGE_CODE = "CARVOLF";

export type PreviewGarage = { name: string; address: string | null; gstin: string | null; icon: string | null; cover: string | null };

/** Console → Branding preview: the real CarVolf garage, or null when it doesn't exist (e.g. locally). */
export async function brandingPreviewGarage(): Promise<PreviewGarage | null> {
  await requirePlatform("branding");
  const [g] = await db
    .select({ id: garage.id, name: garage.name, gstin: garage.gstin, logoKey: garage.logoKey, coverKey: garage.coverKey })
    .from(garage)
    .where(and(eq(garage.code, PREVIEW_GARAGE_CODE), isNull(garage.deletedAt)));
  if (!g) return null;
  const [b] = await db
    .select({ line1: branch.addressLine1, pincode: branch.pincode, city: city.name, state: state.name, gstin: branch.gstin })
    .from(branch)
    .leftJoin(city, eq(city.id, branch.cityId))
    .leftJoin(state, eq(state.id, branch.stateId))
    .where(and(eq(branch.garageId, g.id), eq(branch.isPrimary, true), isNull(branch.deletedAt)));
  const address = b ? [b.line1, [b.city, b.state].filter(Boolean).join(", "), b.pincode].filter(Boolean).join(", ") || null : null;
  return { name: g.name, address, gstin: b?.gstin ?? g.gstin, icon: g.logoKey, cover: g.coverKey };
}
