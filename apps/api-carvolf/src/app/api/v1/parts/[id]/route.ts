import { apiRoute, fromAction } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { deletePart } from "@bms-carvolf/core/features/inventory/parts/actions";

/** DELETE /api/v1/parts/{id} (inventory/delete, checked here first so a refusal is a 403). */
export const DELETE = apiRoute(async (_request, _ctx, route) => {
  await assertCan("inventory", "delete");
  const rawId = (await route.params).id;
  const id = Array.isArray(rawId) ? rawId[0] ?? "" : rawId;
  return fromAction(await deletePart(id));
});
