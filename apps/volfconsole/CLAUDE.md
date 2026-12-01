@AGENTS.md

# CarVolf Console — working notes for Claude

- Read `README.md` first: this repository is the CarVolf platform console only. Garage screens live in `CarVolf/CVBMS-Garage`.
- Before writing any UI, copy, docs or commit text, load the `taste` skill (`.claude/skills/taste`, if present). Follow `docs/design/design-system.md` for every screen.
- Every console page calls `requirePlatform(area)`, and every action calls `assertPlatform(area)`, from `src/server/auth/session.ts`. `src/proxy.ts` is a convenience redirect, not a security check.
- Changes to garages and their data write `logPlatformActivity` in the same transaction. Money is paise via `src/lib/money.ts`.
- `CarVolf/CVBMS-Garage` owns the database schema and migrations. Never generate migrations here: make the change there, then copy `src/server/db/schema` and `drizzle/` across (README → Shared with the garage app).
- Every `<form>` sets `method="post"`. Long forms use `useUnsavedChanges`. Overlays mount through `<Presence>`.
- Cache Components is on: session reads sit inside `<Suspense>`.
- In correlated subqueries in `sql` templates, write the outer column fully qualified (`"garage"."id"`).
- Run `npm test` (with `TEST_DATABASE_URL`) before finishing.
