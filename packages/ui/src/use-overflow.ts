"use client"

import { useEffect, useState, type RefObject } from "react"

export type Overflow = {
  /** False until the first measurement in the browser. */
  measured: boolean
  /** Content is wider than the box. */
  overflowing: boolean
  /** Scrolled away from the start / not yet at the end (for edge fades). */
  fadeStart: boolean
  fadeEnd: boolean
}

const NONE: Overflow = { measured: false, overflowing: false, fadeStart: false, fadeEnd: false }

/**
 * Watches an element for horizontal overflow (size changes and scrolling). Measures
 * `scrollWidth`, which counts overflowing content whether the box scrolls or not.
 */
export function useHorizontalOverflow(ref: RefObject<HTMLElement | null>): Overflow {
  const [state, setState] = useState<Overflow>(NONE)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth
      const next: Overflow = {
        measured: true,
        overflowing: max > 1,
        fadeStart: max > 1 && el.scrollLeft > 1,
        fadeEnd: max > 1 && el.scrollLeft < max - 1,
      }
      setState((prev) =>
        prev.measured && prev.overflowing === next.overflowing && prev.fadeStart === next.fadeStart && prev.fadeEnd === next.fadeEnd ? prev : next
      )
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    for (const child of Array.from(el.children)) ro.observe(child)
    el.addEventListener("scroll", measure, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener("scroll", measure)
    }
  }, [ref])
  return state
}
