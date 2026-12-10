import { apiRoute, ok } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { listParts, partFilterOptions, STOCK_FILTERS } from "@bms-carvolf/core/features/inventory/parts/queries";
import { parseListParams } from "@bms-carvolf/core/lib/list-params";

/**
 * GET /api/v1/parts?q=&stock=in_stock|low_stock|out_of_stock&category=&page=&size=
 * The web's Parts Catalogue with stock at the chosen branch, by name, plus the categories in use
 * for the filter. The search is part names and numbers only. No purchase prices.
 */
export const GET = apiRoute(async (request) => {
  await assertCan("inventory", "view");
  const url = new URL(request.url);
  const params = parseListParams(Object.fromEntries(url.searchParams));
  const stock = url.searchParams.get("stock") ?? undefined;
  const category = url.searchParams.get("category")?.trim() || undefined;
  const filters = { stock: STOCK_FILTERS.includes(stock as (typeof STOCK_FILTERS)[number]) ? stock : undefined, category };
  const [{ rows, total }, options] = await Promise.all([listParts(params, filters), partFilterOptions()]);
  return ok({
    rows: rows.map((r) => ({
      id: r.id,
      name: r.name,
      partNumber: r.partNumber,
      category: r.category,
      brand: r.brand,
      unit: r.unit,
      sellingPrice: Number(r.sellingPrice),
      // Quantities stay numeric strings ("4.000"), as the web sends them.
      onHand: r.onHand,
      available: r.available,
      reorderLevel: r.reorderLevel,
      isUniversal: r.isUniversal,
      models: r.models,
    })),
    total: Number(total),
    categories: options.categories,
    page: params.page,
    size: params.size,
  });
});
