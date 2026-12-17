# api-carvolf-edge: working notes for Claude

- Cloudflare Worker (Hono) with a D1 database. Groundwork only; production is still `apps/api-carvolf` on Vercel + Neon. Read README.md first.
- Never edit `src/db/schema/*` or `src/db/id.ts`: they are generated from `packages/database` by `scripts/sync-schema.mjs`. Schema changes start in `packages/database/src/schema`, then `pnpm db:generate` (root) and `pnpm --filter api-carvolf-edge db:generate`. Commit both migrations. Never hand-edit an applied migration in `migrations/`.
- D1 has no interactive transactions or row locks. Never port code that uses `db.transaction` or `.for("update")` as is. Follow `docs/architecture/adr/0002-d1-port-plan.md`: serialise on the garage, read and decide, then commit one `db.batch([...])` with a guard statement. A batch can't branch on row counts.
- No route may read or write garage data until auth and `garageId` scoping exist here. Public platform reference data (states, plans) lives in `src/routes/reference.ts`: read only, and only the fields a garage already sees.
- Never run `wrangler login`, `wrangler d1 create`, `--remote` migrations or `wrangler deploy` yourself. They change the Cloudflare account, and a person runs them.
- Quantities (`qty()` columns) are INTEGER thousandths on D1, read as decimal strings. In raw SQL, compare them in thousandths.
- Checks: run `pnpm --filter api-carvolf-edge typecheck`, `lint` and `test` one at a time (one script per command). Here, lint is the schema drift check. `test:spikes` runs the phase 0 spikes.
