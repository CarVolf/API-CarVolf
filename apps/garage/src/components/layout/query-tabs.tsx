"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@bms-carvolf/ui/utils";
import { segmentedGap, segmentedItem, segmentedItemActive, segmentedPill, segmentedTrack } from "@bms-carvolf/ui/segmented";
import { useSegmentedTrack } from "@bms-carvolf/ui/use-segmented-track";

/**
 * Tabs bound to one query param (?tab=awaiting_qc). Keeps other filters, resets the page.
 * Carries the 24px gap to the content below (`segmentedGap`), like RouteTabs.
 */
export function QueryTabs({
  param,
  tabs,
  value,
  label,
  className,
}: {
  param: string;
  tabs: { value: string; label: string; count?: number }[];
  value: string;
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { ref: trackRef, style: trackStyle } = useSegmentedTrack<HTMLElement>({ pill: true });
  const hrefFor = (v: string) => {
    const next = new URLSearchParams(params);
    next.set(param, v);
    next.delete("page");
    return `${pathname}?${next.toString()}`;
  };
  return (
    <nav ref={trackRef} style={trackStyle} aria-label={label} className={cn(segmentedTrack, segmentedGap, className)}>
      <span aria-hidden data-slot="segmented-pill" className={segmentedPill} />
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <Link
            key={t.value}
            href={hrefFor(t.value)}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(segmentedItem, active && segmentedItemActive)}
          >
            {t.label}
            {t.count != null && <span className="text-xs tabular-nums text-muted-foreground">{t.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
