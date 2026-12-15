import { z } from "zod";

/**
 * Parse list query params (?q=&page=&size=&sort=field.asc). Lists are paginated and sorted
 * on the server; the URL is the state, so views are shareable and survive refresh.
 */
export const PAGE_SIZES = [10, 25, 50] as const;

const schema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  size: z.coerce.number().refine((n): n is (typeof PAGE_SIZES)[number] => (PAGE_SIZES as readonly number[]).includes(n)).catch(25),
  sort: z.string().regex(/^[a-zA-Z_]+\.(asc|desc)$/).optional().catch(undefined),
});

export type ListParams = { q?: string; page: number; size: number; sort?: { field: string; dir: "asc" | "desc" } };

export function parseListParams(
  searchParams: Record<string, string | string[] | undefined>,
  allowedSort: readonly string[] = [],
): ListParams {
  const raw = Object.fromEntries(Object.entries(searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const parsed = schema.parse({ page: 1, size: 25, ...raw });
  const [field, dir] = parsed.sort?.split(".") ?? [];
  return {
    q: parsed.q || undefined,
    page: parsed.page,
    size: parsed.size,
    sort: field && allowedSort.includes(field) ? { field, dir: dir as "asc" | "desc" } : undefined,
  };
}

export const offsetOf = (p: ListParams) => (p.page - 1) * p.size;
