import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** Error codes from docs/architecture/mobile-api-v1.md §4. */
export type ErrorCode =
  | "invalid_request"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "rejected"
  | "rate_limited"
  | "internal";

export function fail(c: Context, status: ContentfulStatusCode, code: ErrorCode, message: string, fieldErrors?: Record<string, string[]>) {
  return c.json({ error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } }, status);
}
