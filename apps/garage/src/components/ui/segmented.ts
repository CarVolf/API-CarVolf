/**
 * The one tab switcher style (docs/design/design-system.md → Tabs): a `bg-component` track holding
 * 36px items with 16px side padding and 4px between them; the active item sits on a white pill
 * with a hairline that slides from tab to tab (`segmentedPill`). Used by <Tabs> (in-page
 * panels), RouteTabs and QueryTabs (URL tabs) and any other tab bar, so every page switches
 * views the same way. Tracks use `useSegmentedTrack({ pill: true })` (sliding pill, active tab
 * scrolled into view, edge fade).
 */
export const segmentedTrack = "relative flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-control-lg bg-ui-bg-component p-1";

export const segmentedItem =
  "relative inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-control border border-transparent px-4 txt-compact-medium-plus whitespace-nowrap text-ui-fg-subtle outline-none hover:text-ui-fg-base focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ui-border-interactive disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

/**
 * Active tab. Pair with aria-current / aria-selected; <Tabs> applies it via data-active. It paints
 * its own pill until the sliding pill is placed (server render, no JS), then the pill takes over.
 */
export const segmentedItemActive = "bg-ui-bg-base text-ui-fg-base hairline border-ui-border-base";

/**
 * The sliding pill: first child of a track using `useSegmentedTrack({ pill: true })`. Hidden until
 * measured; motion lives in globals.css (`[data-slot="segmented-pill"]`).
 */
export const segmentedPill = "pointer-events-none absolute inset-y-1 left-0 rounded-control hairline border-ui-border-base bg-ui-bg-base";

/** Space between a tab bar and what follows it. */
export const segmentedGap = "mb-6";
