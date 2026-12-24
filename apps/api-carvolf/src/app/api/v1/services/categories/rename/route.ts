import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { renameServiceCategory } from "@bms-carvolf/core/features/services/actions";
import { assertManageServices } from "@bms-carvolf/core/features/services/guard";
import type { RenameCategoryInput } from "@bms-carvolf/core/features/services/schemas";

/** POST /api/v1/services/categories/rename { from, to }: renames the category on every service in it. */
export const POST = apiRoute(async (request) => {
  await assertManageServices();
  return fromAction(await renameServiceCategory((await readJson(request)) as RenameCategoryInput));
});
