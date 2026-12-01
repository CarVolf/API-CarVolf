"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** True when the person asked the OS for less motion. False on the server (charts render on the client). */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/**
 * Shared Recharts motion: bars and lines grow in on a smooth ease-out (matching --motion-chart),
 * series after the first start a beat later, and everything is instant under reduced motion.
 * Spread onto a series: <Bar {...chartMotion(0)} />.
 */
export function useChartMotion() {
  const reduced = useReducedMotion();
  return (seriesIndex = 0) =>
    reduced
      ? { isAnimationActive: false as const }
      : { isAnimationActive: true as const, animationDuration: 900, animationBegin: 80 + seriesIndex * 140, animationEasing: "ease-out" as const };
}
