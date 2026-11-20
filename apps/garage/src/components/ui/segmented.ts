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
