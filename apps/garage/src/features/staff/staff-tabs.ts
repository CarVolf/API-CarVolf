/** Primary tabs for Staff, for `PageTabs`. Roles & Permissions only for people with the staff Settings right. */
export function staffTabs(canManageRoles: boolean) {
  return [{ href: "/staff", label: "Staff Directory" }, ...(canManageRoles ? [{ href: "/staff/roles", label: "Roles & Permissions" }] : [])];
}
