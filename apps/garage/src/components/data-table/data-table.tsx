"use client";

import { Fragment, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createColumnHelper, tableFeatures, useTable, type ColumnDef, type RowData } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown } from "lucide-react";
import { cn } from "@bms-carvolf/ui/utils";
import { ScrollRegion } from "@bms-carvolf/ui/scroll-region";

/**
 * Server-driven table on TanStack Table v9 (core features only). Sorting, search and
 * pagination live in the URL; the page's server component fetches the matching rows.
 *
 * Opening a row: render the primary cell (Job ID, invoice number, name) as a `<Link>` to the
 * record so it has link semantics, opens in a new tab and is announced as a link, and pass
 * `onRowClick` for the rest of the row as a convenience. Clicks on links, buttons, fields and
 * menus inside a row (including portalled menus) never trigger `onRowClick`, so cells don't
 * need `stopPropagation()`.
 */
export const tableCore = tableFeatures({});
export type CoreFeatures = typeof tableCore;
export const columnHelper = <T extends RowData>() => createColumnHelper<CoreFeatures, T>();
export type Columns<T extends RowData> = ColumnDef<CoreFeatures, T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Per-column presentation, keyed by column id. */
export type ColumnMeta = {
  align?: "left" | "right";
  /** Server sort key; omit for unsortable columns. */
  sortKey?: string;
  className?: string;
};

type Props<T extends RowData> = {
  columns: Columns<T>;
  data: T[];
  meta?: Record<string, ColumnMeta>;
  getRowId?: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** Rendered instead of the body when data is empty. */
  empty?: React.ReactNode;
  /** Screen-reader caption; also names the scroll region when the table is wider than the screen. */
  caption?: string;
  /**
   * Rows that open to show more (e.g. a customer's vehicles): adds a leading chevron column.
   * `render` returning null leaves that row without a chevron. `label` names the toggle for
   * screen readers ("Show vehicles of Anjali Gupta").
   */
  expandable?: { render: (row: T) => React.ReactNode | null; label: (row: T, open: boolean) => string };
};

/** Elements that handle their own clicks inside a row. */
const INTERACTIVE = "a, button, input, select, textarea, label, summary, [role=button], [role=link], [role=menuitem], [role=checkbox], [role=switch], [role=combobox], [data-row-click-ignore]";

/** True when the click started on a control inside the row (or in a portal rendered from it). */
function fromControl(e: React.SyntheticEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (!e.currentTarget.contains(target)) return true;
  const hit = target.closest(INTERACTIVE);
  return hit != null && hit !== e.currentTarget && e.currentTarget.contains(hit);
}

export function DataTable<T extends RowData>({ columns, data, meta = {}, getRowId, onRowClick, empty, caption, expandable }: Props<T>) {
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
  const toggleRow = (id: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stableColumns = useMemo(() => columns, [columns]);
  const table = useTable({
    features: tableCore,
    columns: stableColumns,
    data,
    getRowId: getRowId ? (row: T) => getRowId(row) : undefined,
  });

  const [sortField, sortDir] = (params.get("sort") ?? "").split(".");
  function toggleSort(key: string) {
    const next = new URLSearchParams(params);
    next.set("sort", sortField === key && sortDir === "asc" ? `${key}.desc` : `${key}.asc`);
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const isEmpty = data.length === 0 && Boolean(empty);

  return (
    <div data-slot="data-table">
      <ScrollRegion label={caption ?? "Table"}>
        <table className="w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          {/* Sticky header: sticks to the page while the table fits the width (ScrollRegion drops its scroll box then). */}
          <thead className="sticky top-0 z-10 bg-card text-left text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {expandable && (
                  <th scope="col" className="w-12 py-3 pr-0 pl-5 shadow-[inset_0_-1px_0_var(--color-border)]">
                    <span className="sr-only">Expand</span>
                  </th>
                )}
                {group.headers.map((header) => {
                  const m = meta[header.column.id] ?? {};
                  const sorted = m.sortKey && sortField === m.sortKey ? sortDir : undefined;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      // Inset shadow, not a border: a collapsed border stays behind when the header sticks.
                      className={cn(
                        "px-5 py-3 text-sm font-medium whitespace-nowrap shadow-[inset_0_-1px_0_var(--color-border)]",
                        m.align === "right" && "text-right",
                        m.className,
                      )}
                    >
                      {header.isPlaceholder ? null : m.sortKey ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(m.sortKey!)}
                          className={cn("inline-flex items-center gap-1 hover:text-foreground", m.align === "right" && "flex-row-reverse")}
                        >
                          <table.FlexRender header={header} />
                          {sorted === "asc" ? <ArrowUp className="size-3.5" /> : sorted === "desc" ? <ArrowDown className="size-3.5" /> : <ChevronsUpDown className="size-3.5 text-muted-foreground" />}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {!isEmpty &&
              table.getRowModel().rows.map((row) => {
                const sub = expandable?.render(row.original) ?? null;
                const open = sub != null && openRows.has(row.id);
                const subId = `${row.id}-more`;
                return (
                  <Fragment key={row.id}>
                    <tr
                        onClick={
                        onRowClick
                          ? (e) => {
                              if (fromControl(e)) return;
                              onRowClick(row.original);
                            }
                          : undefined
                      }
                      // Clickable rows are reachable by keyboard too; keys pressed inside a link, button or field keep their own meaning.
                      tabIndex={onRowClick ? 0 : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                              e.preventDefault();
                              onRowClick(row.original);
                            }
                          : undefined
                      }
                      className={cn(
                        "border-b border-border last:border-0 hover:bg-accent",
                      open && "border-transparent bg-background",
                        onRowClick && "cursor-pointer focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                      )}
                    >
                      {expandable && (
                        <td className="py-3 pr-0 pl-5 align-top">
                          {sub != null && (
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-controls={open ? subId : undefined}
                              aria-label={expandable.label(row.original, open)}
                              onClick={() => toggleRow(row.id)}
                              className="flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <ChevronRight aria-hidden className={cn("size-4 transition-transform duration-[120ms] ease-out motion-reduce:transition-none", open && "rotate-90")} />
                            </button>
                          )}
                        </td>
                      )}
                      {row.getAllCells().map((cell) => {
                        const m = meta[cell.column.id] ?? {};
                        return (
                          <td key={cell.id} className={cn("px-5 py-3 align-middle", m.align === "right" && "text-right tabular-nums", m.className)}>
                            <table.FlexRender cell={cell} />
                          </td>
                        );
                      })}
                    </tr>
                    {open && (
                      <tr id={subId} className="border-b border-border bg-background last:border-0">
                        <td colSpan={row.getAllCells().length + 1} className="px-5 pt-0 pb-5">
                          {sub}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
          </tbody>
        </table>
      </ScrollRegion>
      {/* Outside the scroll box so the message stays on screen at 375px however wide the columns are. */}
      {isEmpty && <div data-slot="data-table-empty">{empty}</div>}
    </div>
  );
}
