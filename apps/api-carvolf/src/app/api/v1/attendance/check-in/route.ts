import { apiRoute, fromAction, readJson } from "@bms-carvolf/core/server/api/handler";
import { selfCheckIn } from "@bms-carvolf/core/features/attendance/actions";
import { selfCheckBody } from "@bms-carvolf/core/features/attendance/api";

/**
 * POST /api/v1/attendance/check-in with { "code"?, "latitude"?, "longitude"? }: checks the signed-in person
 * in for today, through the web's selfCheckIn. The garage's settings decide whether the poster's code and the
 * phone's location are needed: 422 names the field (code, location), 409 is any other refusal.
 */
export const POST = apiRoute(async (request) => fromAction(await selfCheckIn(selfCheckBody(await readJson(request)))));
