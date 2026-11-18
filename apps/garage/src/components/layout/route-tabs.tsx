"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { segmentedGap, segmentedItem, segmentedItemActive, segmentedPill, segmentedTrack } from "@/components/ui/segmented";
import { useSegmentedTrack } from "@/components/ui/use-segmented-track";

/** Tabs that are routes (shareable URLs, server-rendered panels). First tab matches exactly. */
export function RouteTabs({ tabs, label, className }: { tabs: { href: string; label: string }[]; label: string; className?: string }) {
  const pathname = usePathname();
  const { ref: trackRef, style: trackStyle } = useSegmentedTrack<HTMLElement>({ pill: true });
  return (
    <nav ref={trackRef} style={trackStyle} aria-label={label} className={cn(segmentedTrack, segmentedGap, className)}>
      <span aria-hidden data-slot="segmented-pill" className={segmentedPill} />
      {tabs.map((t, i) => {
        const active = i === 0 ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);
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
