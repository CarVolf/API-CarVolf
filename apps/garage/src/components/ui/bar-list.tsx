import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export type BarListItem = {
  key: string;
  label: string;
  value: number;
  /** Muted text after the label ("12 invoices"). */
  hint?: string;
  /** Makes the row a link (e.g. filter the list by this reason). */
  href?: string;
  /** Current filter: blue bar, label in medium weight, `aria-current`. */
  selected?: boolean;
};

/**
 * A labelled horizontal bar per item, scaled to the largest value. Label and value are text, the
 * bar is decoration (hidden from screen readers), so it reads as a plain list. Bars grow in with
 * `cv-grow-x`. No card of its own: put it in a `Card` with a `CardTitle`.
 */
export function BarList({
  items,
  label,
  empty,
  format = formatNumber,
  total,
  tone = "chart",
}: {
  items: BarListItem[];
  /** Accessible name of the list. */
  label: string;
  /** Shown when there is nothing to draw (no items, or every value is 0). */
  empty: string;
  /** Formats each value, e.g. `(p) => formatINR(p / 100)` for paise. Defaults to `formatNumber`. */
  format?: (value: number) => string;
  /** When set, each value is followed by its share of this total ("· 40%"). */
  total?: number;
  /** `chart`: CarVolf blue bars; `neutral`: grey bars, so a `selected` one stands out. */
  tone?: "chart" | "neutral";
}) {
  const max = Math.max(0, ...items.map((i) => i.value));
  if (items.length === 0 || max === 0) return <p className="txt-compact-small text-ui-fg-muted">{empty}</p>;
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map((item, idx) => {
        const width = Math.max((item.value / max) * 100, item.value > 0 ? 1 : 0);
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 txt-compact-small">
              <span className={cn("min-w-0 truncate text-ui-fg-subtle", item.selected && "font-medium text-ui-fg-base")}>
                {item.label}
                {item.hint && <span className="text-ui-fg-muted"> · {item.hint}</span>}
              </span>
              <span className="shrink-0 txt-numeric text-ui-fg-base">
                {format(item.value)}
                {total ? <span className="text-ui-fg-muted"> · {Math.round((item.value * 100) / total)}%</span> : null}
              </span>
            </span>
            <span aria-hidden className="block h-2 overflow-hidden rounded-tag bg-ui-bg-component">
              <span
                className={cn(
                  "cv-grow-x block h-full rounded-tag",
                  item.selected ? "bg-ui-bg-interactive" : tone === "chart" ? "bg-chart-1" : "bg-ui-fg-muted",
                )}
                style={{ width: `${width}%`, ["--cv-i" as string]: idx }}
              />
            </span>
          </>
        );
        return (
          <li key={item.key}>
            {item.href ? (
              <Link
                href={item.href}
                replace
                scroll={false}
                aria-current={item.selected ? "true" : undefined}
                className="-mx-2 flex flex-col gap-1 rounded-inner px-2 py-1 hover:bg-ui-bg-subtle-hover"
              >
                {body}
              </Link>
            ) : (
              <div className="flex flex-col gap-1 py-1">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
