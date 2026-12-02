"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@bms-carvolf/ui/button";
import { formatNumber } from "@bms-carvolf/utils/format";

/** "1–25 of 312" with previous/next, bound to ?page=. */
export function Pagination({ total, page, size }: { total: number; page: number; size: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pages = Math.max(1, Math.ceil(total / size));
  const go = (p: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(p));
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };
  if (total === 0) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return (
    <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
      <p className="text-sm text-muted-foreground tabular-nums">
        {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </p>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={page >= pages} onClick={() => go(page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
