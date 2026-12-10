import "server-only";
import { z } from "zod";

/*
 * Master lists on the console app (/api/console/v1/master/*). Each area's route lists several kinds of row (states and
 * cities, makes and models, ...), so rows go out in one shape the app shows as a list row: the name, a detail line,
 * a meta line of counts, and a status when the list has one. The web's own tables stay the source of truth.
 */

export const masterSearch = <K extends readonly [string, ...string[]]>(kinds: K) =>
  z.object({
    kind: z.enum(kinds),
    /** In the body, so it never reaches a URL or a log. */
    q: z.string().trim().max(100).optional(),
    page: z.number().int().min(1).max(10_000).default(1),
    limit: z.number().int().min(1).max(50).default(25),
    /** Also return the area's counts (first page). */
    withSummary: z.boolean().default(false),
  });

/** `values`: the row's raw fields, for an edit form (only in areas the app can edit). */
export type MasterRow = { id: string; name: string; detail: string | null; meta: string | null; status: string | null; values?: Record<string, string | boolean | null> };
export type MasterStat = { label: string; value: number };

const n = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString("en-IN")} ${value === 1 ? one : many}`;

/** "12 models · 1 vehicle": the counts a row shows, zeros left out unless every one is zero. */
export function counts(...parts: [number, string, string?][]): string {
  const shown = parts.filter(([v]) => v > 0);
  return (shown.length ? shown : parts.slice(0, 1)).map(([v, one, many]) => n(v, one, many)).join(" · ");
}

export const line = (...parts: (string | number | null | undefined | false)[]) => parts.filter((p) => p != null && p !== "" && p !== false).join(" · ") || null;
