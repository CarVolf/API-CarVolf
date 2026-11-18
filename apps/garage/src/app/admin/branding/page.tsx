import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { BrandingForm } from "@/features/platform/branding/branding-form";
import { brandingForConsole } from "@/features/platform/branding/queries";
import { formatDateTime } from "@/lib/format";
import { requirePlatform } from "@/server/auth/session";

export const metadata: Metadata = { title: "Branding" };

export default async function BrandingPage() {
  await requirePlatform("branding");
  const { settings, updatedAt, updatedBy } = await brandingForConsole();
  return (
    <>
      <PageHeader
        title="Branding"
        description={updatedAt ? `Last changed ${formatDateTime(updatedAt)}${updatedBy ? ` by ${updatedBy}` : ""}.` : "Using the default seal. Nothing has been changed yet."}
      />
      <BrandingForm defaults={settings} canEdit />
    </>
  );
}
