"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { segmentedGap, segmentedItem, segmentedItemActive, segmentedPill, segmentedTrack } from "@/components/ui/segmented";
import { useSegmentedTrack } from "@/components/ui/use-segmented-track";

/**
 * Tabs that are routes (shareable URLs, server-rendered panels). First tab matches exactly; the
 * others also match their sub-pages, and when two match (/job-sheets and /job-sheets/payments)
 * the longer link wins.
 */
export function RouteTabs({ tabs, label, className }: { tabs: { href: string; label: string }[]; label: string; className?: string }) {
  const pathname = usePathname();
  const { ref: trackRef, style: trackStyle } = useSegmentedTrack<HTMLElement>({ pill: true });
  const matches = (t: { href: string }, i: number) => (i === 0 ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`));
  const activeHref = tabs.filter(matches).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav ref={trackRef} style={trackStyle} aria-label={label} className={cn(segmentedTrack, segmentedGap, className)}>
      <span aria-hidden data-slot="segmented-pill" className={segmentedPill} />
      {tabs.map((t) => {
        const active = t.href === activeHref;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(segmentedItem, active && segmentedItemActive)}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
