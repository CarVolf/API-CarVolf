import { apiRoute, ApiError } from "@bms-carvolf/core/server/api/handler";
import { createdFrom } from "@bms-carvolf/core/server/api/forms";
import { assertCan } from "@bms-carvolf/core/server/auth/session";
import { idFromPath } from "@bms-carvolf/core/features/job-sheets/api";
import { addConditionPhoto } from "@bms-carvolf/core/features/job-sheets/actions";

const MULTIPART = "Send the photo as multipart/form-data.";

/**
 * POST /api/v1/job-cards/{id}/photos as multipart/form-data: phase ("before" | "after"), photo (image
 * file) and area (optional, e.g. "Bonnet"), through the web's addConditionPhoto. The photo comes back
 * in the job card's inspectionPoints with its `phase`; remove it with DELETE
 * /api/v1/job-cards/{id}/inspection-points/{pointId}. 201 { id }.
 */
export const POST = apiRoute<{ id: string }>(async (request, _session, route) => {
  await assertCan("job_sheets", "edit");
  const id = idFromPath((await route.params).id);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) throw new ApiError(400, "invalid_request", MULTIPART);
  const form = await request.formData().catch(() => null);
  if (!form) throw new ApiError(400, "invalid_request", MULTIPART);
  return createdFrom(await addConditionPhoto(id, form));
});
