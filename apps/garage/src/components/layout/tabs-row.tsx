import { cn } from "@/lib/utils";

/**
 * One row under the top bar: tabs or filters on the left, the page's actions facing them on the
 * right (primary action last). From 768px up they always share the line: the actions keep their
 * size and a tab track that runs out of room scrolls (active tab in view, edge fade). Below
 * that the actions wrap under the tabs. Tabs inside take `className="mb-0"`; the row carries
 * the 24px gap to what follows.
 */
export function TabsRow({ children, actions, className }: { children?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-center justify-between gap-3 md:flex-nowrap", className)}>
      <div className="min-w-0 md:flex-1">{children}</div>
      {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2 md:shrink-0 md:flex-nowrap">{actions}</div>}
    </div>
  );
}
