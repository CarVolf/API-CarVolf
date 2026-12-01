/**
 * URL tab bars (RouteTabs, QueryTabs, plan picker) drawn exactly like Ghost-UI <Tabs>
 * (src/components/ui/tabs.tsx, `.cn-tabs-*` in src/styles/ghost-ui-style.css): a 40px `bg-muted`
 * track with 3px inset, `rounded-md` items, the active item on a white card with a soft shadow
 * that slides from tab to tab (`segmentedPill`, useSegmentedTrack). A track wider than its column
 * scrolls, with the active tab kept in view.
 */
export const segmentedTrack =
  "relative flex h-10 w-fit max-w-full items-center overflow-x-auto no-scrollbar rounded-lg bg-muted p-[3px] text-muted-foreground";

export const segmentedItem =
  "relative inline-flex h-full shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 text-sm font-medium whitespace-nowrap text-foreground/60 outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0";

/**
 * Active tab. Pair with aria-current / aria-selected. It paints its own highlight until the
 * sliding pill is placed (server render, no JS), then the pill takes over.
 */
export const segmentedItemActive = "bg-card text-foreground shadow-sm";

/** The sliding highlight: first child of a track using `useSegmentedTrack({ pill: true })`. */
export const segmentedPill = "pointer-events-none absolute inset-y-[3px] left-0 rounded-md bg-card shadow-sm";

/** Space between a tab bar and what follows it. */
export const segmentedGap = "mb-4";

/*
 * Underline tabs: the page's primary tabs (RouteTabs, SectionTabs). Plain text on the page, the
 * active tab in primary blue with a 2px blue bar that slides from tab to tab (same pill mechanics:
 * `underlineBar` first in the track, useSegmentedTrack({ pill: true })). The hairline under them
 * runs the width of the row (TabsRow draws it). Secondary tabs (QueryTabs, in-page Tabs) stay
 * segmented.
 */
export const underlineTrack = "relative flex h-14 w-fit max-w-full items-stretch overflow-x-auto no-scrollbar";

export const underlineItem =
  "relative inline-flex shrink-0 items-center justify-center gap-1.5 px-4 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:rounded-md focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0";

/** Active underline tab; paints its own bar until the sliding one is placed. */
export const underlineItemActive = "text-primary shadow-[inset_0_-2px_0_var(--color-primary)]";

/** The sliding blue bar: first child of an underline track. */
export const underlineBar = "pointer-events-none absolute bottom-0 left-0 h-0.5 bg-primary";
