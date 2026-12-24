import { apiRoute, ApiError, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { assignSheetEngineer } from "@bms-carvolf/core/features/job-sheets/actions";

/**
 * PUT /api/v1/job-cards/{id}/engineer with { "engineerStaffId": "<staff id>" }, or "" for nobody.
 * Changes only the engineer: the bay and expected delivery stay as they are. Any job card that isn't
 * delivered, returned without repair or cancelled, as the web's Assign To.
 */
export const PUT = apiRoute<{ id: string }>(async (request, _session, route) => {
  await assertCan("job_sheets", "edit");
  const id = idFromPath((await route.params).id);
  const { engineerStaffId } = await readJson(request);
  // A missing field must not read as "nobody" and clear the engineer.
  if (typeof engineerStaffId !== "string") throw new ApiError(400, "invalid_request", "Send engineerStaffId: a staff id, or \"\" for nobody.");
  return fromAction(await assignSheetEngineer(id, { engineerStaffId }));
});
