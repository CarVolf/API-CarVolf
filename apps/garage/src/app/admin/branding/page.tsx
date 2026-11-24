import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { MasterTabs } from "@/features/platform/masters/master-tabs";
import { BrandingForm } from "@/features/platform/branding/branding-form";
import { BrandAssetCard } from "@/features/platform/branding/brand-assets-panel";
import { brandingForConsole, brandingPreviewGarage, getBrandAssets } from "@/features/platform/branding/queries";
import { formatDateTime } from "@/lib/format";
import { requirePlatform } from "@/server/auth/session";

export const metadata: Metadata = { title: "Platform Branding" };

export default async function BrandingPage() {
  const ctx = await requirePlatform("branding");
  const [{ settings, updatedAt, updatedBy }, assets, previewGarage] = await Promise.all([brandingForConsole(), getBrandAssets(), brandingPreviewGarage()]);
  const superAdmin = ctx.platform.role === "super_admin";
  return (
    <>
      <PageHeader title="Platform Branding" description="Logos and the Powered by line shown across the platform." />
      <MasterTabs />
      <div className="grid gap-4 lg:grid-cols-3">
        <BrandAssetCard slot="brandLogoDark" assets={assets} canEdit={superAdmin} />
        <BrandAssetCard slot="garageIcon" assets={assets} canEdit={superAdmin} />
        <BrandAssetCard slot="garageCover" assets={assets} canEdit={superAdmin} />
      </div>

      <div className="mt-8 mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Documents</h2>
        {updatedAt && (
          <p className="text-sm text-muted-foreground">
            Powered by line last changed {formatDateTime(updatedAt)}
            {updatedBy ? ` by ${updatedBy}` : ""}
          </p>
        )}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <BrandAssetCard slot="brandLogoLight" assets={assets} canEdit={superAdmin} />
        <div className="lg:col-span-2">
          <BrandingForm
            defaults={settings}
            canEdit
            preview={{
              garage: previewGarage,
              defaultIcon: assets.garageIcon ?? null,
              defaultCover: assets.garageCover ?? null,
              logoSrc: assets.brandLogoLight ?? null,
            }}
          />
        </div>
      </div>
    </>
  );
}
