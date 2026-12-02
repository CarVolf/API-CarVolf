import { PageTabs } from "@/components/layout/page-tabs";
import type { PlatformArea } from "@bms-carvolf/config/modules";
import { requirePlatform } from "@/server/auth/session";

/** Master DB: one sidebar entry, one tab per master (src/app/admin/layout.tsx). */
export const MASTER_TABS: { area: PlatformArea; href: string; label: string }[] = [
  { area: "service_master", href: "/admin/master/services", label: "Service Master" },
  { area: "vehicle_master", href: "/admin/master/vehicles", label: "Vehicle Master" },
  { area: "parts_master", href: "/admin/master/parts", label: "Parts Master" },
  { area: "locations", href: "/admin/master/locations", label: "Location Master" },
  { area: "service_master", href: "/admin/master/facilities", label: "Facility Master" },
  { area: "branding", href: "/admin/branding", label: "Platform Branding" },
];
export const MASTER_AREAS = [...new Set(MASTER_TABS.map((t) => t.area))];

/** The Master DB tab row with the page's primary action on the right. */
export async function MasterTabs({ actions }: { actions?: React.ReactNode }) {
  const ctx = await requirePlatform();
  const tabs = MASTER_TABS.filter((t) => ctx.platform.areas.includes(t.area));
  return <PageTabs tabs={tabs} label="Master DB" actions={actions} matchSubpages />;
}
