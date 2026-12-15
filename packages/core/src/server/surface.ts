import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { NextRequest } from "next/server";
import { apiRequestRoute, appSurface, isApiDeployment, parseSurface, SURFACE_HEADER, type Surface } from "@bms-carvolf/authorization/surface";

/*
 * The surface (garage or console) the current request belongs to.
 *
 * Each web deployment serves one surface for its whole life (APP_SURFACE), so there it is simply the
 * deployment's. CarVolf-API (APP_SURFACE=api) serves both from one process: every route enters
 * runAsSurface with the surface its proxy put in SURFACE_HEADER, and everything surface-dependent
 * (the auth instance, cookie names, session rules, secrets, origins) reads currentSurface().
 * Anything that runs on the API deployment outside a route wrapper throws rather than guess.
 */

const store = new AsyncLocalStorage<Surface>();
/** Set while a route handler runs (withRequestSurface): Next's updateTag works only in Server Actions. */
const routeHandler = new AsyncLocalStorage<true>();

/** Whether this code runs inside a route handler (as opposed to a Server Action or a page render). */
export function inRouteHandler(): boolean {
  return routeHandler.getStore() === true;
}

export function currentSurface(): Surface {
  const surface = store.getStore();
  if (surface) return surface;
  if (isApiDeployment()) throw new Error("No surface for this request. Wrap the route in apiRoute, consoleRoute or surfaceRoute.");
  return appSurface();
}

/** Runs `fn` (and everything it awaits) as `surface`. */
export function runAsSurface<T>(surface: Surface, fn: () => T): T {
  return store.run(surface, fn);
}

/**
 * The surface a request belongs to: on CarVolf-API, the one its proxy set (null if missing or
 * malformed: the caller answers 404); elsewhere the deployment's.
 */
export function requestSurface(headers: Pick<Headers, "get">): Surface | null {
  if (!isApiDeployment()) return appSurface();
  return parseSurface(headers.get(SURFACE_HEADER));
}

/**
 * The request as the handler should see it: a route handler gets the URL the client sent, not the
 * one the proxy rewrote to, so the web apps' /garage or /console prefix is removed here too (Better
 * Auth matches its /api/auth paths on it; logs and audit record route patterns from it).
 */
export function servedRequest<R extends Request>(request: R): R {
  const url = new URL(request.url);
  const { path } = apiRequestRoute(url.pathname);
  if (path === url.pathname) return request;
  url.pathname = path;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return new NextRequest(url, { method: request.method, headers: request.headers, body: hasBody ? request.body : null, signal: request.signal, ...(hasBody ? { duplex: "half" } : {}) } as ConstructorParameters<typeof NextRequest>[1]) as unknown as R;
}

/**
 * Runs `run` with the served request (servedRequest) as the request's surface. On CarVolf-API a
 * request without a valid surface header never reaches a handler (404): its proxy always sets one,
 * so a missing header means a request that didn't come through it.
 */
export function withRequestSurface<R extends Request>(request: R, run: (served: R) => Promise<Response>): Promise<Response> {
  const surface = requestSurface(request.headers);
  if (!surface) return Promise.resolve(Response.json({ error: { code: "not_found", message: "Not found." } }, { status: 404, headers: { "Cache-Control": "no-store" } }));
  const served = servedRequest(request);
  return routeHandler.run(true, () => runAsSurface(surface, () => run(served)));
}

/** A route handler that runs as its request's surface (for routes outside apiRoute/consoleRoute). */
export function surfaceRoute<R extends Request, A extends unknown[]>(handler: (request: R, ...rest: A) => Promise<Response>): (request: R, ...rest: A) => Promise<Response> {
  return (request, ...rest) => withRequestSurface(request, (served) => handler(served, ...rest));
}
