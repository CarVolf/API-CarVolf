"use client";

import { useState, type ReactNode } from "react";
import { Presence } from "@/components/ui/presence";

/**
 * The last non-null value, so an overlay keyed by a selected row (`editing`, `target`) still
 * has its data while the exit transition runs after the caller clears the selection.
 * Pass a referentially stable value (state, a prop, or a memo), not an object built inline.
 */
export function useKept<T>(value: T | null | undefined): T | null {
  const [kept, setKept] = useState<T | null>(value ?? null);
  // Remember the latest selection (state set during render, React's documented pattern).
  if (value != null && value !== kept) setKept(value);
  return value ?? kept;
}

/**
 * `<Presence>` for an overlay that belongs to a selected value: open while `value` is set,
 * and rendered with the last value during the exit.
 *
 *   <PresenceFor value={editing}>{(row, open) => <BayDialog row={row} open={open} onClose={…} />}</PresenceFor>
 */
export function PresenceFor<T>({ value, children }: { value: T | null | undefined; children: (value: T, open: boolean) => ReactNode }) {
  const kept = useKept(value);
  return <Presence open={value != null}>{(open) => (kept != null ? children(kept, open) : null)}</Presence>;
}
