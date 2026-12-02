import { cn } from "@bms-carvolf/ui/utils";

/**
 * A row of tabs with the page's actions and filters. Pages use it through `PageTabs` (primary
 * tabs under the top bar) or directly for a secondary row (status tabs above a table, or a bare
 * filter row).
 *
 * Order: tabs on the left, then actions, then filters (selects, dates) with the search box last,
 * in the far right corner. They share one line whenever it fits; when they don't, the tabs keep
 * their width (a track wider than the page scrolls), the actions stay beside them and the filters
 * move onto the next line, right-aligned, search still last. Everything on a line is vertically
 * centred. Tabs inside take `className="mb-0"`; filters are a `<TableToolbar inline>`; the row
 * carries the 16px gap to what follows.
 *
 * `primary`: a 56px tab line on a hairline across the row (drawn at 56px so it stays under the
 * tab line when filters wrap). Straight after the top bar it joins it: white, edge to edge, no gap
 * (globals.css, `[data-page-bar] + [data-tabs-row="primary"]`).
 */
export function TabsRow({
  children,
  filters,
  actions,
  variant = "secondary",
  className,
}: {
  children?: React.ReactNode;
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const primary = variant === "primary";
  return (
    <div
      data-tabs-row={variant}
      className={cn(
        "relative mb-4 flex flex-wrap items-center justify-end gap-3",
        primary && "min-h-14 before:pointer-events-none before:absolute before:inset-x-0 before:top-14 before:h-px before:-translate-y-px before:bg-border",
        className,
      )}
    >
      <div className="mr-auto flex max-w-full min-w-0 shrink-0 items-center self-stretch">{children}</div>
      {actions && <div className={cn("flex flex-wrap items-center justify-end gap-2", primary && "min-h-14")}>{actions}</div>}
      {filters && <div className="flex max-w-full items-center justify-end">{filters}</div>}
    </div>
  );
}
