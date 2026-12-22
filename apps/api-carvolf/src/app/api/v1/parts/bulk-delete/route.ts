import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { deleteParts } from "@bms-carvolf/core/features/inventory/parts/actions";
import type { BulkDeleteInput } from "@bms-carvolf/core/features/inventory/parts/actions";

/** POST /api/v1/parts/bulk-delete (inventory/delete, checked here first so a refusal is a 403). */
export const POST = apiRoute(async (request) => {
  await assertCan("inventory", "delete");
  const body = await readJson(request);
  return fromAction(await deleteParts(body as BulkDeleteInput));
});
