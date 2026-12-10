import { useEffect, useRef } from "react";
import type { Option } from "@/components/forms/fields";
import { BAY_TYPE_LABELS, BAY_TYPES, BRANCH_TYPES } from "@bms-carvolf/core/features/branches/schemas";

export const BRANCH_TYPE_OPTIONS: Option[] = BRANCH_TYPES.map((t) => ({ value: t, label: t }));
export const BAY_TYPE_OPTIONS: Option[] = BAY_TYPES.map((t) => ({ value: t, label: BAY_TYPE_LABELS[t] }));

/** Clears the city when the chosen state changes (not on mount, so saved values survive). */
export function useCityReset(stateId: string | undefined, clearCity: () => void) {
  const previous = useRef(stateId);
  const clear = useRef(clearCity);
  useEffect(() => {
    clear.current = clearCity;
  });
  useEffect(() => {
    if (previous.current === stateId) return;
    previous.current = stateId;
    clear.current();
  }, [stateId]);
}
