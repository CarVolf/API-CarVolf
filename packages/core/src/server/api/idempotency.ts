import "server-only";
import { createHash } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { apiIdempotency } from "@bms-carvolf/database/schema";
import { db } from "../db";
import { ApiError } from "./handler";

/*
 * Idempotency-Key (docs/architecture/api-platform-database.md §4.1): a repeated create answers with the
 * first answer instead of creating again. The first caller claims (principal, id, key); a repeat with
 * the same body gets the stored answer, with another body a refusal, and while the first is still
 * running "try again". Answers up to 4xx are kept for a day. A 5xx, a 401 or a 429 is not an answer, so
 * the claim is dropped and a retry runs again.
 *
 * If the server dies between the save and the stored answer, the claim lapses after LEASE_MS and the
 * retry runs again: whatever it creates needs its own guard (appointment.idempotency_key).
 */

const LEASE_MS = 60_000;
const KEEP_MS = 24 * 60 * 60_000;
const KEY = /^[A-Za-z0-9_-]{8,64}$/;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** JSON with object keys in order, so the same body always has the same hash. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
}

export type Principal = { principal: "staff" | "customer"; principalId: string };

/** The key as kept on the business row, which is unique per garage: one caller's key can't meet another's. */
export const ownKey = (who: Principal, key: string) => sha256(`${who.principal}:${who.principalId}:${key}`);

export async function idempotent(
  request: Request,
  who: Principal,
  opts: { route: string; body: unknown; onError: (err: unknown) => Response },
  run: (key: string) => Promise<Response>,
): Promise<Response> {
  const key = request.headers.get("idempotency-key") ?? "";
  if (!KEY.test(key)) throw new ApiError(400, "invalid_request", "Send an Idempotency-Key header: a new UUID for each request the person makes.");
  const now = Date.now();
  const lease = new Date(now + LEASE_MS);
  const claim = { ...who, key, method: request.method, route: opts.route, requestHash: sha256(canonical(opts.body)), state: "in_progress", lockedUntil: lease, expiresAt: new Date(now + KEEP_MS) };
  const mine = and(eq(apiIdempotency.principal, who.principal), eq(apiIdempotency.principalId, who.principalId), eq(apiIdempotency.key, key));

  await db.delete(apiIdempotency).where(lt(apiIdempotency.expiresAt, new Date(now))); // tenant-scope: expired keys of every garage
  let [row] = await db.insert(apiIdempotency).values(claim).onConflictDoNothing().returning({ id: apiIdempotency.id });
  if (!row) {
    const [held] = await db.select().from(apiIdempotency).where(mine); // tenant-scope: the caller's own key
    if (held && (held.requestHash !== claim.requestHash || held.route !== claim.route || held.method !== claim.method)) {
      throw new ApiError(422, "idempotency_key_reused", "This Idempotency-Key was used for a different request. Send a new one.");
    }
    if (held?.state === "completed") return Response.json(held.responseBody, { status: held.responseStatus ?? 200, headers: { "cache-control": "private, no-store", "idempotent-replay": "true" } });
    // Take over a claim whose server died. Only one of several retries matches the old lease.
    if (held && held.lockedUntil.getTime() <= now) {
      // tenant-scope: the caller's own key
      [row] = await db.update(apiIdempotency).set({ lockedUntil: lease }).where(and(eq(apiIdempotency.id, held.id), eq(apiIdempotency.lockedUntil, held.lockedUntil), eq(apiIdempotency.state, "in_progress"))).returning({ id: apiIdempotency.id });
    }
    if (!row) throw new ApiError(409, "request_in_progress", "This request is still being sent. Wait a moment and try again.", undefined, { "retry-after": "2" });
  }

  const own = eq(apiIdempotency.id, row.id);
  const response = await run(key).catch(opts.onError);
  if (response.status >= 500 || response.status === 401 || response.status === 429) {
    await db.delete(apiIdempotency).where(own); // tenant-scope: the claim made above
  } else {
    // tenant-scope: the claim made above
    await db.update(apiIdempotency).set({ state: "completed", responseStatus: response.status, responseBody: await response.clone().json() }).where(own);
  }
  return response;
}
