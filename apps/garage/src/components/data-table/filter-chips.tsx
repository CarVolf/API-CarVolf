"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type FilterChip = { value: string; label: string; count?: number };

/**
 * Filter chips bound to one query param (?status=approved). The spec's filter control for a
 * short set of values: "filters are chips, not tabs". Keeps the other params and drops `page`
 * (plus anything in `reset`). Choosing `defaultValue` removes the param, so the plain URL is
 * the default view. Selected chip: blue hairline on `bg-highlight`, text in the hover blue
 * (`fg-interactive-hover`, #0759BD, 6:1 on the tint; the brand blue fails AA at 13px).
 */
export function FilterChips({
  param,
  options,
  label,
  value,
  defaultValue,
  reset = [],
  className,
}: {
  param: string;
  options: FilterChip[];
  /** Accessible name of the chip group, e.g. "Request status". */
  label: string;
  /** Current value. Defaults to the URL value, else `defaultValue`. */
  value?: string;
  /** The value shown when the param is absent; choosing it removes the param. */
  defaultValue?: string;
  /** Other params to clear when the filter changes (e.g. a selected record). */
  reset?: string[];
  className?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = value ?? params.get(param) ?? defaultValue ?? "";
  const hrefFor = (v: string) => {
    const next = new URLSearchParams(params);
    if (v === defaultValue) next.delete(param);
    else next.set(param, v);
    next.delete("page");
    for (const key of reset) next.delete(key);
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  return (
    <nav aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const active = o.value === current;
        return (
          <Link
            key={o.value}
            href={hrefFor(o.value)}
            replace
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-control hairline px-3 txt-compact-small-plus whitespace-nowrap",
              active
                ? "border-ui-border-interactive bg-ui-bg-highlight text-ui-fg-interactive-hover"
                : "border-ui-border-base bg-ui-bg-base text-ui-fg-subtle hover:bg-ui-bg-base-hover hover:text-ui-fg-base",
            )}
          >
            {o.label}
            {o.count != null && <span className={cn("txt-numeric", !active && "text-ui-fg-muted")}>{formatNumber(o.count)}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
