import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { deleteParts } from "@/features/inventory/parts/actions";
import type { BulkDeleteInput } from "@/features/inventory/parts/actions";

/** POST /api/v1/parts/bulk-delete; the existing action enforces inventory.delete. */
export const POST = apiRoute(async (request) => {
  const body = await readJson(request);
  return fromAction(await deleteParts(body as BulkDeleteInput));
});
