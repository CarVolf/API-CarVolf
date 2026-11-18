"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Params that pick a view rather than narrow it; clearing filters keeps them. */
const VIEW_PARAMS = ["tab"];

/**
 * The action on a "no results for this filter" state: the same page with search, filters and
 * paging dropped, on the same tab.
 */
export function ClearFiltersButton({ keep = VIEW_PARAMS }: { keep?: string[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const next = new URLSearchParams();
  for (const key of keep) {
    const v = params.get(key);
    if (v) next.set(key, v);
  }
  const qs = next.toString();
  return (
    <Button variant="secondary" nativeButton={false} render={<Link href={qs ? `${pathname}?${qs}` : pathname} replace scroll={false} />}>
      Clear Filters
    </Button>
  );
}
