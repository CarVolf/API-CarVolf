"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Longest overlay exit in globals.css (--motion-sheet-exit) plus a frame of slack. */
export const OVERLAY_EXIT_MS = 320;

/**
 * Mount an overlay (sheet, dialog) only while it's needed, without losing its animations.
 *
 * `{open && <Form open />}` skips both: Base UI doesn't animate a popup that mounts already
 * open, and unmounting on close cuts the exit short. Presence mounts the child closed, opens
 * it on the next frame (so the enter transition runs), and keeps it mounted until the exit
 * transition has finished. Form state still resets on every open, as before.
 *
 *   <Presence open={editOpen}>{(open) => <CustomerForm open={open} onOpenChange={setEditOpen} />}</Presence>
 */
export function Presence({ open, children }: { open: boolean; children: (open: boolean) => ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);

  // Mount as soon as it's asked for (state set during render, React's documented pattern).
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(frame);
    }
    // Closing: the child already gets open=false (open && shown). Reopening during the exit
    // reverses the transition; after it, unmount and reset so the next open animates in again.
    const timer = setTimeout(() => {
      setMounted(false);
      setShown(false);
    }, OVERLAY_EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  return mounted ? <>{children(open && shown)}</> : null;
}
