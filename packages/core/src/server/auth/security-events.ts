import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import { securityEvent } from "@bms-carvolf/database/schema";
import { currentSurface } from "../surface";
import { surfaceAuthSecret } from "../../env";
import { sessionPolicy } from "@bms-carvolf/authorization/session-policy";
import { ipPrefix, shortUserAgent, type SecurityEventKind } from "@bms-carvolf/authorization/security-event";
import { db } from "../db";
import type { DbOrTx } from "../db/types";
import { log } from "../observability/logger";
import { clientIpFrom } from "../rate-limit";

/**
 * The authentication audit trail (security_event, G6 in docs/security/rbac-permission-matrix.md).
 * Stores who, which app, what happened, the IP's network and a short browser string. Never a
 * password, token, cookie or raw email.
 */
export type SecurityEventInput = {
  event: SecurityEventKind;
  userId?: string | null;
  /** Who caused it, when not the person themselves (an admin disabling someone). */
  actorId?: string | null;
  /** The address typed at sign-in, for attempts that matched no account; stored only as a keyed hash. */
  email?: string | null;
  headers?: Pick<Headers, "get"> | null;
  detail?: Record<string, unknown>;
};

/** Keyed, so the table can't be matched against a list of known addresses. Keyed by the request surface's own auth secret. */
function emailHash(email: string): string {
  const key = surfaceAuthSecret();
  return createHmac("sha256", key).update(`security-event-email:${email.trim().toLowerCase()}`, "utf8").digest("hex").slice(0, 32);
}

/**
 * The client a request came through, when it isn't the browser: set by the console app's API around
 * each request (src/server/api/console-handler.ts), never from a header the caller controls. Events
 * recorded inside carry it as detail.client, so the trail tells phone sign-ins from browser ones.
 */
const auditClient = new AsyncLocalStorage<"console_app">();

export function withAuditClient<T>(client: "console_app", run: () => Promise<T>): Promise<T> {
  return auditClient.run(client, run);
}

function row(e: SecurityEventInput) {
  const client = auditClient.getStore();
  return {
    event: e.event,
    app: sessionPolicy(currentSurface()).app,
    userId: e.userId ?? null,
    actorId: e.actorId ?? null,
    emailHash: e.email && !e.userId ? emailHash(e.email) : null,
    ipPrefix: e.headers ? ipPrefix(clientIpFrom(e.headers)) : null,
    userAgent: e.headers ? shortUserAgent(e.headers.get("user-agent")) : null,
    detail: client ? { ...e.detail, client } : (e.detail ?? null),
  };
}

/**
 * Inside a business transaction (revocation, password change): written with the change, and a
 * failure fails the change, as with logActivity.
 */
export async function recordSecurityEvent(conn: DbOrTx, e: SecurityEventInput): Promise<void> {
  await conn.insert(securityEvent).values(row(e));
}

/**
 * Around sign-in and sign-out, outside any transaction: a failed write is logged for the error
 * tracker and never stops someone signing in or out.
 */
export async function recordSecurityEventSafely(e: SecurityEventInput): Promise<void> {
  try {
    await db.insert(securityEvent).values(row(e));
  } catch (err) {
    log.error("security_event.write_failed", { event: e.event, error: err instanceof Error ? err : String(err) });
  }
}
