"use client";

import { usePathname } from "next/navigation";
import { activeNavKey } from "@bms-carvolf/config/navigation";
import type { NavGroup } from "./app-shell";
import { NavLink } from "./nav-link";

/**
 * The sidebar's groups and links. Items with `match` (garage entries that cover several pages)
 * light up by the longest matching path, so /inventory/purchase-orders marks Purchase Orders
 * and not Inventory; items without it use NavLink's own path check.
 */
export function SidebarNav({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const matched = groups.flatMap((g) => g.items).filter((i): i is typeof i & { match: string[] } => !!i.match);
  const activeKey = matched.length > 0 ? activeNavKey(matched, pathname) : null;

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 text-xs font-medium tracking-wide text-sidebar-label uppercase">{group.label}</p>
          {group.items.map((item) => (
            <NavLink key={item.key} href={item.href} icon={item.icon} active={item.match ? item.key === activeKey : undefined}>
              {item.label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
