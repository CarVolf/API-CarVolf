import { sectionTabs, type NavEntryKey } from "@/config/navigation";
import { visibleModules, type Access } from "@/lib/access";
import { RouteTabs } from "./route-tabs";

/**
 * Tabs across the pages one sidebar entry covers (Service Orders: Check-In to Completed),
 * limited to the pages this person can open. Renders nothing when only one is open to them.
 * Goes under the page title, like every other tab row.
 */
export function SectionTabs({ entry, access, label, className }: { entry: NavEntryKey; access: Access; label: string; className?: string }) {
  const tabs = sectionTabs(entry, visibleModules(access));
  if (tabs.length < 2) return null;
  return <RouteTabs label={label} tabs={tabs} className={className} />;
}
