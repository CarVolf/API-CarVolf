/*
 * Browser instrumentation. Sentry loads only when NEXT_PUBLIC_SENTRY_DSN was set at build time
 * and this is a production build; the condition is inlined at build, so otherwise the SDK is
 * not even in the bundle. Loaded after hydration starts (fire-and-forget), which keeps it off
 * the critical path.
 */

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn && process.env.NODE_ENV === "production") {
  void Promise.all([import("@sentry/nextjs"), import("@bms-carvolf/core/server/observability/scrub")]).then(([Sentry, { scrubBreadcrumb, scrubEvent }]) => {
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "production",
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
      tracesSampleRate: 0,
      // Session replay is not added: it would record customer names, phones and amounts.
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    });
  });
}
