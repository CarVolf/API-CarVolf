import { z } from "zod";
import { publicConsoleRoute } from "@bms-carvolf/core/server/api/console-handler";
import { fingerprintSignIn } from "@bms-carvolf/core/server/api/console-auth";
import { ApiError, ok, rateLimited, readJson } from "@bms-carvolf/core/server/api/handler";
import { limitByIp, RATE_LIMITS } from "@bms-carvolf/core/server/rate-limit";
import { publicKey } from "../schema";

const schema = z.object({
  publicKey,
  challenge: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  // ECDSA over P-256 with SHA-256, DER, as base64.
  signature: z.string().min(1).max(128).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

/** POST /api/console/v1/auth/fingerprint/sign-in: { publicKey, challenge, signature } → { token, expiresAt, absoluteExpiresAt, user }. */
export const POST = publicConsoleRoute(async (request) => {
  const limited = await limitByIp("console-fingerprint", RATE_LIMITS.consoleFingerprintIp);
  if (!limited.allowed) return rateLimited(limited, "Too many sign-in attempts. Wait a minute and try again.");
  const parsed = schema.safeParse(await readJson(request));
  if (!parsed.success) throw new ApiError(422, "validation_failed", "This phone's fingerprint key can't be used.");
  return ok(await fingerprintSignIn(parsed.data));
});
