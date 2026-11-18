"use client"

import { useRef } from "react"
import { cn } from "@/lib/utils"
import { useHorizontalOverflow } from "@/components/ui/use-overflow"

/**
 * Horizontal scroll wrapper for wide tables. While the content overflows it is a named,
 * keyboard-focusable region (`role="region"`, `aria-label`, `tabIndex=0`) so keyboard users
 * can scroll it (WCAG 2.1.1, axe `scrollable-region-focusable`). When nothing overflows it
 * drops the scroll box (`overflow-visible`), so a `sticky top-0` header sticks to the page.
 * Server render starts as a scroll box, so a phone never scrolls sideways before hydration.
 */
export function ScrollRegion({
  label,
  className,
  children,
}: {
  /** Names the region for screen readers, e.g. the table caption. */
  label: string
  className?: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { measured, overflowing } = useHorizontalOverflow(ref)
  return (
    <div
      ref={ref}
      data-slot="scroll-region"
      data-overflowing={overflowing || undefined}
      role={overflowing ? "region" : undefined}
      aria-label={overflowing ? label : undefined}
      tabIndex={overflowing ? 0 : undefined}
      className={cn(
        // Inline-size containment: the table's width never feeds back into the parent's
        // min-content size (a grid/flex item would otherwise grow to fit it once the scroll box is dropped).
        "relative w-full [contain:inline-size]",
        overflowing || !measured ? "overflow-x-auto" : "overflow-visible",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ui-border-interactive",
        className
      )}
    >
      {children}
    </div>
  )
}
