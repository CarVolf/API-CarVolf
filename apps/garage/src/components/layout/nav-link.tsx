"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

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
    "bg-ui-sidebar-active-bg text-ui-sidebar-active-fg hover:bg-ui-sidebar-active-bg hover:text-ui-sidebar-active-fg [&_svg]:text-ui-sidebar-active-fg";

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center gap-3 rounded-control-lg px-3 txt-compact-medium-plus text-ui-sidebar-fg transition-colors duration-[120ms] ease-standard hover:bg-ui-sidebar-hover hover:text-ui-sidebar-fg-strong [&_svg]:size-[18px] [&_svg]:text-ui-sidebar-icon",
        active
          ? activeFill
          : "has-data-pending:bg-ui-sidebar-active-bg has-data-pending:text-ui-sidebar-active-fg has-data-pending:[&_svg]:text-ui-sidebar-active-fg",
      )}
    >
      {icon}
      {children}
      <PendingMark />
    </Link>
  );
}
