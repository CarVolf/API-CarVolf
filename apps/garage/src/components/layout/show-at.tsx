"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/**
 * Render children only while a media query matches. For widgets that would otherwise mount
 * twice (sidebar and phone top bar) and duplicate their effects, e.g. the notifications bell
 * polling. Renders nothing on the server; the client shows the right one after hydration.
 */
export function ShowAt({ media, children }: { media: string; children: ReactNode }) {
  const matches = useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(media);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(media).matches,
    () => false,
  );
  return matches ? <>{children}</> : null;
}
