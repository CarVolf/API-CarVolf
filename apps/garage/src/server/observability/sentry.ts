import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";
import { scrubBreadcrumb, scrubEvent } from "./scrub";

/**
 * Server and edge Sentry client. Loaded by src/instrumentation.ts only when SENTRY_DSN is set
 * and NODE_ENV is production, so development never initialises (or sends) anything.
 */
export function initSentry(runtime: "nodejs" | "edge") {
  const rate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0");
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    enabled: true,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.VERCEL_ENV ?? "production",
    // Collect nothing personal: no user fields, cookies, bodies, query strings, DB parameters
    // or stack-frame locals. scrubEvent() strips anything that slips through.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent", "content-type", "accept", "accept-language"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      queues: false,
    },
    tracesSampleRate: Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : 0,
    maxBreadcrumbs: 50,
    initialScope: { tags: { runtime } },
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The active garage id from the cv_garage cookie (an id, never a name), for tagging. */
export function garageIdFromHeaders(headers: Record<string, string | string[] | undefined>): string | null {
  const raw = headers.cookie;
  const cookie = Array.isArray(raw) ? raw.join("; ") : raw;
  const m = cookie?.match(/(?:^|;\s*)cv_garage=([^;]+)/);
  return m && UUID.test(m[1]!) ? m[1]! : null;
}

export const captureRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const garageId = garageIdFromHeaders(request.headers);
  Sentry.withScope((scope) => {
    if (garageId) scope.setTag("garage_id", garageId);
    scope.setTag("route_type", context.routeType);
    Sentry.captureRequestError(error, request, context);
  });
};
