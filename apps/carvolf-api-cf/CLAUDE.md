# carvolf-api-cf: working notes for Claude

- Cloudflare Worker (Hono) with a D1 database. Groundwork only; production is still `apps/carvolf-api` on Vercel + Neon. Read README.md first.
- Never edit `src/db/schema/*` or `src/db/id.ts`: they are generated from `packages/database` by `scripts/sync-schema.mjs`. Schema changes start in `packages/database/src/schema`, then `pnpm db:generate` (root) and `pnpm --filter carvolf-api-cf db:generate`. Commit both migrations. Never hand-edit an applied migration in `migrations/`.
- D1 has no interactive transactions or row locks. Never port code that uses `db.transaction` or `.for("update")` as is. Use one `db.batch([...])` with conditional writes and check the row counts.
- No route may read or write garage data until auth and `garageId` scoping exist here.
- Never run `wrangler login`, `wrangler d1 create`, `--remote` migrations or `wrangler deploy` yourself. They change the Cloudflare account, and a person runs them.
- Checks: `pnpm --filter carvolf-api-cf typecheck lint test`. Here, lint is the schema drift check.
