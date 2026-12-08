import { apiRoute, fromAction, readJson } from "@/server/api/handler";
import { assertCan } from "@/server/auth/session";
import { passIdFromPath } from "@/features/delivery/api";
import { verifyOtpAction } from "@/features/delivery/actions";

/**
 * POST /api/v1/gate-passes/{id}/verify-otp with { "otp": "123456" }: release on the receiver's OTP.
 * A wrong OTP is 200 with { released: false, reason: "mismatch", attemptsLeft }, so the count shows.
 */
export const POST = apiRoute<{ id: string }>(async (request, _session, route) => {
  await assertCan("delivery", "edit");
  const id = passIdFromPath((await route.params).id);
  const body = await readJson(request);
  return fromAction(await verifyOtpAction(id, { otp: typeof body.otp === "string" ? body.otp : "" }));
});
