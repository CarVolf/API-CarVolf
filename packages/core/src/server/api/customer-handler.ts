import "server-only";
import * as Sentry from "@sentry/nextjs";
import type { z } from "zod";
import { customerApiEnabled } from "../../env";
import { fieldErrorsFrom } from "../../lib/action";
import { isUuid } from "../../lib/validation";
import { isBearerRequest } from "../auth/bearer";
import { customerFrom, isRegistered, type Customer, type RegisteredCustomer } from "../customer/auth";
import { log } from "../observability/logger";
import { scrubText } from "../observability/scrub";
import { limitByUser, RATE_LIMITS } from "../rate-limit";
import { currentSurface, surfaceRoute } from "../surface";
import { ApiError, apiError, rateLimited, readJson, type RouteContext } from "./handler";

/*
 * The customer website's and app's API (/api/customer/v1, docs/architecture/customer-api-v1.md). Every
 * route.ts under src/app/api/customer/v1 exports handlers made by customerRoute or publicCustomerRoute
 * (guardrail: tests/guardrails/api-customer-routes.test.ts), so each request gets the same checks: the
 * API is switched on, the caller uses a customer's bearer token (never a cookie, never a staff token),
 * they have finished registering, and the per-account rate limit.
 *
 * The customer has no garage and no staff rights: handlers call features/customer-app, never a staff
 * action or query, and pass it the account from here, never an id from the request.
 */

type Params = Record<string, string | string[]>;
type RouteHandler<P extends Params> = (request: Request, route: RouteContext<P>) => Promise<Response>;

/** For the three sign-in calls only: no session yet, so no token check. */
export function publicCustomerRoute<P extends Params = Params>(handler: RouteHandler<P>): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) => respond(request, "none", () => handler(request, route)));
}

/** Every other route. `unfinished: true` also admits someone who has signed in but not given all their details yet. */
export function customerRoute<P extends Params = Params>(handler: (request: Request, customer: RegisteredCustomer, route: RouteContext<P>) => Promise<Response>): RouteHandler<P>;
export function customerRoute<P extends Params = Params>(handler: (request: Request, customer: Customer, route: RouteContext<P>) => Promise<Response>, options: { unfinished: true }): RouteHandler<P>;
export function customerRoute<P extends Params = Params>(
  handler: (request: Request, customer: RegisteredCustomer, route: RouteContext<P>) => Promise<Response>,
  options: { unfinished?: boolean } = {},
): RouteHandler<P> {
  return surfaceRoute((request: Request, route: RouteContext<P>) =>
    respond(request, "customer", async () => {
      const customer = isBearerRequest(request.headers) ? await customerFrom(request.headers) : null;
      if (!customer) throw new ApiError(401, "unauthenticated", "Sign in again.");
      const limited = await limitByUser("customer-api", customer.id, RATE_LIMITS.customerApiAccount);
      if (!limited.allowed) return rateLimited(limited, "Too many requests. Wait a minute and try again.");
      if (!isRegistered(customer) && !options.unfinished) throw new ApiError(403, "details_required", "Finish your details first.");
      // The overloads give a handler that also serves unfinished customers the wider type.
      return handler(request, customer as RegisteredCustomer, route);
    }));
}

async function respond(request: Request, auth: "customer" | "none", run: () => Promise<Response>): Promise<Response> {
  const started = Date.now();
  // Off (the default) or reached through the console: the API doesn't exist.
  if (!customerApiEnabled() || currentSurface() === "console") return apiError(404, "not_found", "Not found.");
  const response = await run().catch(customerErrorResponse);
  // Path only: ids, never an address, a number, a name or a search.
  log.info("api.request", { method: request.method, path: new URL(request.url).pathname, status: response.status, ms: Date.now() - started, auth });
  return response;
}

/**
 * A thrown error as an answer. Unexpected ones are cleaned before they are logged or reported: a failed
 * query's message lists its values, and Postgres can quote one in its own, which here are customers'
 * addresses, numbers and names. The query text and the Postgres error code (SQLSTATE) are enough to find the fault.
 */
export function customerErrorResponse(err: unknown): Response {
  if (err instanceof ApiError) return apiError(err.status, err.code, err.message, err.fieldErrors, err.headers);
  const clean = cleanError(err);
  log.error("api.error", { error: clean });
  Sentry.captureException(clean);
  return apiError(500, "internal", "The server couldn't finish that. Try again.");
}

function cleanError(err: unknown): Error {
  if (!(err instanceof Error)) return new Error("Unknown error in the customer API.");
  const cause = err.cause as { name?: unknown; code?: unknown } | undefined;
  const why = cause ? ` (${String(cause.code ?? cause.name ?? "unknown cause")})` : "";
  // Long runs of digits as well: scrubText misses a number written +919829012345.
  const clean = new Error(scrubText(err.message.split("\nparams:")[0]!).replace(/\+?\d{10,}/g, "[number]") + why);
  clean.name = err.name;
  // Stack frames only: the first lines repeat the message.
  clean.stack = [`${clean.name}: ${clean.message}`, ...(err.stack ?? "").split("\n").filter((l) => /^\s+at /.test(l))].join("\n");
  return clean;
}

// ---------- For handlers ----------

/** The checked body. `message` is the first thing wrong, because the apps show it as it is. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  throw new ApiError(422, "validation_failed", parsed.error.issues[0]!.message, fieldErrorsFrom(parsed.error));
}

export const readBody = async <S extends z.ZodType>(request: Request, schema: S) => parseBody(schema, await readJson(request));

/** The {id} in the path. One that isn't a UUID gets the same answer as a record that doesn't exist. */
export async function pathId(route: RouteContext<{ id: string }>, gone: string): Promise<string> {
  const { id } = await route.params;
  if (!isUuid(id)) throw new ApiError(404, "not_found", gone);
  return id;
}
