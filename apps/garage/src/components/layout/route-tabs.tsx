"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@bms-carvolf/ui/utils";
import { segmentedGap, segmentedItem, segmentedItemActive, segmentedPill, segmentedTrack, underlineBar, underlineItem, underlineItemActive, underlineTrack } from "@bms-carvolf/ui/segmented";
import { useSegmentedTrack } from "@bms-carvolf/ui/use-segmented-track";

/**
 * Tabs that are routes (shareable URLs, server-rendered panels). First tab matches exactly; the
 * others also match their sub-pages, and when two match (/job-sheets and /job-sheets/payments)
 * the longer link wins. A tab can also be a view of one page (`/overview?tab=engineers`): it
 * matches when the path and its query values match, and beats the page's plain tab. Route tabs are a page's primary tabs, so they default to the underline
 * look; pass `variant="segmented"` for a secondary row under other tabs (QC Queue/History).
 */
export function RouteTabs({
  tabs,
  label,
  className,
  variant = "underline",
  matchSubpages = false,
}: {
  tabs: { href: string; label: string }[];
  label: string;
  className?: string;
  variant?: "underline" | "segmented";
  /** The first tab also matches its sub-pages (tabs that are separate sections, like Master DB). */
  matchSubpages?: boolean;
}) {
  const u = variant === "underline";
  const pathname = usePathname();
  const params = useSearchParams();
  const { ref: trackRef, style: trackStyle } = useSegmentedTrack<HTMLElement>({ pill: true });
  /** How well a tab matches the current URL: -1 no match, otherwise path length + 1000 per matching query value. */
  const score = (t: { href: string }, i: number) => {
    const [path, query = ""] = t.href.split("?");
    const pathOk = (i === 0 && !matchSubpages) || query ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);
    if (!pathOk) return -1;
    const wanted = [...new URLSearchParams(query)];
    if (wanted.some(([k, v]) => params.get(k) !== v)) return -1;
    return path.length + wanted.length * 1000;
  };
  const activeHref = tabs
    .map((t, i) => ({ href: t.href, s: score(t, i) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)[0]?.href;
  return (
    <nav ref={trackRef} style={trackStyle} aria-label={label} data-tabs={variant} className={cn(u ? underlineTrack : segmentedTrack, segmentedGap, className)}>
      <span aria-hidden data-slot="segmented-pill" className={u ? underlineBar : segmentedPill} />
      {tabs.map((t) => {
        const active = t.href === activeHref;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(u ? underlineItem : segmentedItem, active && (u ? underlineItemActive : segmentedItemActive))}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
