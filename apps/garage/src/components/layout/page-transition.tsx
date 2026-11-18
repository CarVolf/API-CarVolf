"use client";

import { ViewTransition } from "react";
import { usePathname } from "next/navigation";

/**
 * Animates the page body when the route changes (docs/design/design-system.md → Motion): keyed
 * by pathname, so moving to another page plays exit + enter (globals.css `.page-exit` /
 * `.page-enter`), while tab, filter and sheet changes on the same page (?tab=, ?new=1) don't.
 * Browser View Transitions via React: no animation library, nothing to download. Browsers
 * without support simply swap the page.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} enter="page-enter" exit="page-exit" default="none">
      <div className="min-w-0 flex-1">{children}</div>
    </ViewTransition>
  );
}
