import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { deleteServiceCategory } from "@bms-carvolf/core/features/services/actions";
import { assertManageServices } from "@bms-carvolf/core/features/services/guard";

/** POST /api/v1/services/categories/delete { name }: deletes the category; its services stay, under Other Services. */
export const POST = apiRoute(async (request) => {
  await assertManageServices();
  const { name } = await readJson(request);
  return fromAction(await deleteServiceCategory(name as string));
});
