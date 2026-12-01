import { can, MY_ATTENDANCE_HREF, type Access } from "@bms-carvolf/authorization/access";

/** Primary tabs for Attendance (for `PageTabs`), limited to what this person can open. */
export function attendanceTabs(access: Access): { href: string; label: string }[] {
  const tabs: { href: string; label: string }[] = [];
  if (can(access, "attendance", "view")) {
    tabs.push(
      { href: "/attendance", label: "Today" },
      { href: "/attendance/register", label: "Monthly Register" },
      { href: "/attendance/calendar", label: "Staff Calendar" },
      { href: "/attendance/leave", label: "Leave Requests" },
    );
  }
  if (can(access, "attendance", "settings")) tabs.push({ href: "/attendance/settings", label: "Settings" });
  tabs.push({ href: MY_ATTENDANCE_HREF, label: "My Attendance" });
  return tabs;
}
