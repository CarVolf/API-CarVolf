"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@bms-carvolf/ui/utils";

/** Marks its Link while the navigation it started is in flight (see NavLink). */
function PendingMark() {
  const { pending } = useLinkStatus();
  return pending ? <span data-pending hidden /> : null;
}

/**
 * Sidebar link on the matte-black sidebar; the active page gets the blue fill. The fill moves
 * to the clicked link at once (useLinkStatus) so a slow network never leaves a click unanswered.
 * Pass `active` when the caller decides (one entry covering several pages); otherwise the
 * link is active on its own path and below it.
 */
export function NavLink({
  href,
  icon,
  active: activeProp,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  active?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isRoot = href === "/admin";
  const active = activeProp ?? (isRoot ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const activeFill =
    "bg-sidebar-active text-sidebar-active-foreground hover:bg-sidebar-active hover:text-sidebar-active-foreground [&_svg]:text-sidebar-active-foreground";

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-sidebar-fg transition-colors duration-[120ms] ease-out hover:bg-sidebar-hover hover:text-sidebar-fg-strong [&_svg]:size-[18px] [&_svg]:text-sidebar-icon",
        active
          ? activeFill
          : "has-data-pending:bg-sidebar-active has-data-pending:text-sidebar-active-foreground has-data-pending:[&_svg]:text-sidebar-active-foreground",
      )}
    >
      {icon}
      {children}
      <PendingMark />
    </Link>
  );
}
