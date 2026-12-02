import { Suspense } from "react";
import { Building2, CircleGauge, ClipboardCheck, Cog, Layers, MapPinned, Palette, ToggleRight, UserCog, Car, Wrench } from "lucide-react";
import { AppShell, type NavGroup } from "@/components/layout/app-shell";
import { ShellFallback } from "@/components/layout/shell-fallback";
import { PLATFORM_AREAS, type PlatformArea } from "@bms-carvolf/config/modules";
import { requirePlatform } from "@/server/auth/session";

const ICONS: Record<PlatformArea, React.ReactNode> = {
  garages: <Building2 />,
  approvals: <ClipboardCheck />,
  plans: <Layers />,
  features: <ToggleRight />,
  vehicle_master: <Car />,
  service_master: <Wrench />,
  locations: <MapPinned />,
  parts_master: <Cog />,
  admins: <UserCog />,
  branding: <Palette />,
};
const GROUPS: { label: string; areas: PlatformArea[] }[] = [
  { label: "Garages", areas: ["garages", "approvals", "plans", "features"] },
  { label: "Master Data", areas: ["vehicle_master", "service_master", "locations", "parts_master"] },
  { label: "Platform", areas: ["admins", "branding"] },
];

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <ConsoleShell>{children}</ConsoleShell>
    </Suspense>
  );
}

async function ConsoleShell({ children }: { children: React.ReactNode }) {
  const ctx = await requirePlatform();
  const groups: NavGroup[] = [
    { label: "Console", items: [{ key: "home", label: "Overview", href: "/admin", icon: <CircleGauge /> }] },
    ...GROUPS.map((g) => ({
      label: g.label,
      items: PLATFORM_AREAS.filter((a) => g.areas.includes(a.key) && ctx.platform.areas.includes(a.key)).map((a) => ({
        key: a.key,
        label: a.label,
        href: a.href,
        icon: ICONS[a.key],
      })),
    })),
  ].filter((g) => g.items.length > 0);

  return (
    <AppShell
      context="Platform Console"
      groups={groups}
      user={{ name: ctx.user.name, subtitle: ctx.platform.role === "super_admin" ? "Super Admin" : "Admin", profileHref: "/admin/profile" }}
    >
      {children}
    </AppShell>
  );
}
