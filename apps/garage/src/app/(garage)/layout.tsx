import { Suspense } from "react";
import { AppShell, type NavGroup } from "@/components/layout/app-shell";
import { BranchSwitcher } from "@/components/layout/branch-switcher";
import { NotificationsBell } from "@/components/layout/notifications-bell";
import { ShellFallback } from "@/components/layout/shell-fallback";
import { MODULE_GROUPS } from "@/config/modules";
import { MODULE_ICONS } from "@/config/module-icons";
import { visibleModules } from "@/lib/access";
import { requireGarage } from "@/server/auth/session";

// The session is read at request time, so it streams in behind Suspense (Cache Components).
export default function GarageLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <GarageShell>{children}</GarageShell>
    </Suspense>
  );
}

async function GarageShell({ children }: { children: React.ReactNode }) {
  const ctx = await requireGarage();
  const modules = visibleModules(ctx.access);
  const groups: NavGroup[] = MODULE_GROUPS.map((g) => ({
    label: g.label,
    items: modules
      .filter((m) => m.group === g.key)
      .map((m) => {
        const Icon = MODULE_ICONS[m.key];
        return { key: m.key, label: m.label, href: m.href, icon: <Icon /> };
      }),
  })).filter((g) => g.items.length > 0);

  return (
    <AppShell
      context={ctx.garage.name}
      groups={groups}
      user={{ name: ctx.user.name, subtitle: ctx.staff.roleName ?? "Staff" }}
      switcher={<BranchSwitcher tone="sidebar" branches={ctx.branches} activeId={ctx.branch.id} />}
      notifications={<NotificationsBell tone="sidebar" />}
    >
      {children}
    </AppShell>
  );
}
