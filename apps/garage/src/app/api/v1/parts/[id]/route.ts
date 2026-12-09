import { apiRoute, fromAction } from "@/server/api/handler";
import { deletePart } from "@/features/inventory/parts/actions";

/** DELETE /api/v1/parts/{id}; the existing action enforces inventory.delete. */
export const DELETE = apiRoute(async (_request, _ctx, route) => {
  const rawId = (await route.params).id;
  const id = Array.isArray(rawId) ? rawId[0] ?? "" : rawId;
  return fromAction(await deletePart(id));
});
