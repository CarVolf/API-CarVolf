import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { monthLabel, shiftMonth } from "@bms-carvolf/core/features/attendance/rules";

/** Previous / next month links that keep the page's other query params. */
export function MonthSwitcher({ month, path, params = {}, maxMonth }: { month: string; path: string; params?: Record<string, string | undefined>; maxMonth?: string }) {
  const href = (m: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    q.set("month", m);
    return `${path}?${q.toString()}`;
  };
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const nextDisabled = maxMonth != null && next > maxMonth;
  return (
    <div className="flex items-center gap-1">
      <Button asChild variant="ghost" size="icon" aria-label={`Previous month, ${monthLabel(prev)}`}>
        <Link href={href(prev)}>
          <ChevronLeft />
        </Link>
      </Button>
      <span className="min-w-32 text-center text-sm font-medium tabular-nums">{monthLabel(month)}</span>
      {nextDisabled ? (
        <Button variant="ghost" size="icon" aria-label="Next month" disabled>
          <ChevronRight />
        </Button>
      ) : (
        <Button asChild variant="ghost" size="icon" aria-label={`Next month, ${monthLabel(next)}`}>
          <Link href={href(next)}>
            <ChevronRight />
          </Link>
        </Button>
      )}
    </div>
  );
}
