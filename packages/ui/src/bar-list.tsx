import Link from "next/link";
import { formatNumber } from "@bms-carvolf/utils/format";
import { cn } from "./utils";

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
  if (items.length === 0 || max === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul aria-label={label} className="flex flex-col gap-2">
      {items.map((item, idx) => {
        const width = Math.max((item.value / max) * 100, item.value > 0 ? 1 : 0);
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className={cn("min-w-0 truncate text-muted-foreground", item.selected && "font-medium text-foreground")}>
                {item.label}
                {item.hint && <span className="text-muted-foreground"> · {item.hint}</span>}
              </span>
              <span className="shrink-0 tabular-nums text-foreground">
                {format(item.value)}
                {total ? <span className="text-muted-foreground"> · {Math.round((item.value * 100) / total)}%</span> : null}
              </span>
            </span>
            <span aria-hidden className="block h-2 overflow-hidden rounded-md bg-muted">
              <span
                className={cn(
                  "cv-grow-x block h-full rounded-md",
                  item.selected ? "bg-primary" : tone === "chart" ? "bg-chart-1" : "bg-muted-foreground",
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
                className="-mx-2 flex flex-col gap-1 rounded-md px-2 py-1 hover:bg-accent"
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
