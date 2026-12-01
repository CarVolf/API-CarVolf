import { rwrFilterQuery, type RwrFilters } from "./schemas";

/** /rwr with these filters; drops the page and the selected case. */
export function rwrHref(f: RwrFilters): string {
  const qs = rwrFilterQuery(f);
  return qs ? `/rwr?${qs}` : "/rwr";
}
