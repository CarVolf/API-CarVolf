@AGENTS.md

# CarVolf API — working notes for Claude

- This app is every `/api/*` endpoint and nothing else: route handlers under `src/app/api`, no pages. Business logic lives in `packages/core` (`@bms-carvolf/core/<path>`); a handler validates input, calls a core action or query, and answers. Never put business rules here.
- Mobile routes use `apiRoute` / `publicApiRoute` (`@bms-carvolf/core/server/api/handler`); console routes use `consoleRoute` / `publicConsoleRoute` (`.../console-handler`). The guardrails in `tests/guardrails` fail a route that doesn't.
- One build, two deployments: `APP_SURFACE=garage` and `APP_SURFACE=console`, each with the auth secret and sessions of the web app it serves. `BETTER_AUTH_URL` is that web app's origin, not this app's host: browsers come through the web app's `/api/*` forwarding (`API_ORIGIN` in `apps/garage/next.config.ts`). Build any absolute URL for a browser from it (`webOrigin` in `src/proxy.ts`, `appOrigin` in core), never from `request.url`.
- `src/proxy.ts` keeps the checks the garage proxy made for the cookie endpoints (notifications, backups). Handlers still do the real session check.
- Same rules as the garage app for tenancy, audit, rate limits and route handlers (`apps/garage/CLAUDE.md`). Route handlers never call `updateTag`; use `expireGarageTags`.
- Dev: `pnpm dev` at the repo root (or `pnpm dev:garage`) starts this app on :6003 next to the garage app. Tests: `pnpm --filter api-carvolf test`.
