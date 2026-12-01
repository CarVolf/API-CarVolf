"use client"

import { useEffect, useRef, type CSSProperties } from "react"
import { useHorizontalOverflow } from "@/components/ui/use-overflow"

const ACTIVE = '[aria-current="page"], [aria-selected="true"]'
const FADE = "2rem"
/** How long a clicked URL tab holds the pill before it snaps back (navigation abandoned). */
const PENDING_TIMEOUT_MS = 4000

/** Scrolls the track just enough to show `item` clear of the edge fade. */
function reveal(track: HTMLElement, item: HTMLElement) {
  const start = item.offsetLeft - 32
  const end = item.offsetLeft + item.offsetWidth + 32
  if (start < track.scrollLeft) track.scrollLeft = start
  else if (end > track.scrollLeft + track.clientWidth) track.scrollLeft = end - track.clientWidth
}

/** Puts the sliding pill (`segmentedPill`) under `item` via CSS variables on the track. */
function place(track: HTMLElement, item: HTMLElement | null) {
  if (!item) {
    delete track.dataset.pill
    return
  }
  track.style.setProperty("--pill-x", `${item.offsetLeft}px`)
  track.style.setProperty("--pill-w", `${item.offsetWidth}px`)
  // First placement lands without a slide; later ones animate.
  if (!track.dataset.pill) {
    track.dataset.pill = "placed"
    requestAnimationFrame(() => {
      if (track.dataset.pill === "placed") track.dataset.pill = "ready"
    })
  }
}

/**
 * Behaviour for a segmented tab track (RouteTabs, QueryTabs, `<TabsList>`):
 * - keeps the active tab scrolled into view and fades whichever edge has more tabs behind it;
 * - with `pill`, slides one white pill (render `<span className={segmentedPill} />` first in the
 *   track) to the active tab. A clicked URL tab gets the pill at once, before the route commits.
 * Spread `ref` and `style` on the track; the track must be `relative` (offsets are measured from it).
 */
export function useSegmentedTrack<T extends HTMLElement = HTMLElement>({ pill = false }: { pill?: boolean } = {}) {
  const ref = useRef<T>(null)
  const { fadeStart, fadeEnd } = useHorizontalOverflow(ref)

  useEffect(() => {
    const track = ref.current
    if (!track) return
    let pendingTimer: ReturnType<typeof setTimeout> | undefined
    const active = () => track.querySelector<HTMLElement>(ACTIVE)
    const sync = () => {
      clearTimeout(pendingTimer)
      const item = active()
      if (item) reveal(track, item)
      if (pill) place(track, item)
    }
    sync()
    // Tabs switch without remounting the track: follow the active marker.
    const mo = new MutationObserver(sync)
    mo.observe(track, { subtree: true, attributes: true, attributeFilter: ["aria-current", "aria-selected"] })
    if (!pill) return () => mo.disconnect()

    // Widths change with fonts and viewport; keep the pill on its tab.
    const ro = new ResizeObserver(() => place(track, active()))
    ro.observe(track)
    // URL tabs: move the pill on click, before the server answers.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element).closest<HTMLElement>("a[href]")
      if (!link || !track.contains(link) || link.matches(ACTIVE)) return
      place(track, link)
      clearTimeout(pendingTimer)
      pendingTimer = setTimeout(() => place(track, active()), PENDING_TIMEOUT_MS)
    }
    track.addEventListener("click", onClick)
    return () => {
      mo.disconnect()
      ro.disconnect()
      track.removeEventListener("click", onClick)
      clearTimeout(pendingTimer)
    }
  }, [pill])

  const mask =
    fadeStart || fadeEnd
      ? `linear-gradient(to right, ${fadeStart ? "transparent" : "black"}, black ${FADE}, black calc(100% - ${FADE}), ${fadeEnd ? "transparent" : "black"})`
      : undefined
  const style: CSSProperties | undefined = mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined

  return { ref, style }
}
