import { publicConsoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { fingerprintChallenge } from "@bms-carvolf/core/server/api/console-auth";
import { ApiError, ok, rateLimited, readJson } from "@bms-carvolf/core/server/api/handler";
import { limitByIp, RATE_LIMITS } from "@bms-carvolf/core/server/rate-limit";
import { keySchema } from "../schema";

/** POST /api/console/v1/auth/fingerprint/challenge: { publicKey } → { challenge, challengeExpiresAt } (2 minutes, one use). */
export const POST = publicConsoleRoute(async (request) => {
  const limited = await limitByIp("console-fingerprint", RATE_LIMITS.consoleFingerprintIp);
  if (!limited.allowed) return rateLimited(limited, "Too many sign-in attempts. Wait a minute and try again.");
  const parsed = keySchema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "This phone's fingerprint key can't be used.");
  return ok(await fingerprintChallenge(parsed.data.publicKey));
});
