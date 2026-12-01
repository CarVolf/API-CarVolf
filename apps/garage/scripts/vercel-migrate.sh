#!/bin/sh
# Runs before `next build` on Vercel (package.json "vercel-build"). On production builds only, it
# applies pending migrations (drizzle/) so the database is ready before the new code goes live.
# A failed migration fails the build, so the previous deployment keeps serving.
#
# Connection: Neon's direct (unpooled) URL. The Neon integration sets DATABASE_URL_UNPOOLED; a
# DATABASE_URL_DIRECT set by hand also works. Failing both, the direct host is the pooled
# DATABASE_URL's host without "-pooler" (Neon's naming). Nothing here prints a URL.
set -eu

if [ "${VERCEL_ENV:-}" != "production" ]; then
  echo "migrate: not a production build (VERCEL_ENV=${VERCEL_ENV:-unset}), skipping"
  exit 0
fi
# Both Vercel projects (garage app and console) build this repo and share one database. Only the
# garage project migrates, so two builds never race on the same migration.
if [ "${APP_SURFACE:-}" = "console" ]; then
  echo "migrate: console project, skipping (the garage project's build migrates)"
  exit 0
fi

url="${DATABASE_URL_UNPOOLED:-${DATABASE_URL_DIRECT:-}}"
source="DATABASE_URL_UNPOOLED/DATABASE_URL_DIRECT"
if [ -z "$url" ] && [ -n "${DATABASE_URL:-}" ]; then
  url=$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\././')
  source="DATABASE_URL (pooler removed)"
fi
if [ -z "$url" ]; then
  echo "migrate: no database URL in this build's environment; set DATABASE_URL_UNPOOLED or DATABASE_URL_DIRECT" >&2
  exit 1
fi

echo "migrate: applying pending migrations to production (connection from $source)"
DATABASE_URL="$url" npx drizzle-kit migrate
echo "migrate: done"
