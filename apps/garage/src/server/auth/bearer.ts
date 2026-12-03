/**
 * Bearer-token requests: the mobile app (docs/architecture/mobile-api-v1.md). The token is the
 * Better Auth session token, turned back into the session by the bearer plugin (auth.ts).
 * No "server-only" import: the auth route and tests use these helpers too, and none holds a secret.
 */

/** The garage and branch the app is working in; the web keeps these in cookies (session.ts). */
export const GARAGE_HEADER = "x-carvolf-garage";
export const BRANCH_HEADER = "x-carvolf-branch";

/** The header Better Auth's bearer plugin sets on responses that create or refresh a session. */
export const SESSION_TOKEN_HEADER = "set-auth-token";

/** True when the request authenticates with "Authorization: Bearer <token>". */
export function isBearerRequest(h: Pick<Headers, "get">): boolean {
  return /^bearer\s+\S/i.test(h.get("authorization") ?? "");
}

/**
 * The request headers without cookies. A bearer request is identified by its token alone: a session
 * cookie sent alongside it (or an invalid token, which the plugin ignores) must never decide whose
 * request it is.
 */
export function withoutCookies(h: Headers): Headers {
  const copy = new Headers(h);
  copy.delete("cookie");
  return copy;
}

/** A copy of `response` without the session token header (and its CORS exposure). */
export function withoutSessionToken(response: Response): Response {
  if (!response.headers.has(SESSION_TOKEN_HEADER)) return response;
  const headers = new Headers(response.headers);
  headers.delete(SESSION_TOKEN_HEADER);
  const exposed = (headers.get("access-control-expose-headers") ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name && name.toLowerCase() !== SESSION_TOKEN_HEADER);
  if (exposed.length) headers.set("access-control-expose-headers", exposed.join(", "));
  else headers.delete("access-control-expose-headers");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
