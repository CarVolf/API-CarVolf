#!/bin/sh
# Runs before `next build` on Vercel (package.json "vercel-build"). It applies pending migrations
# (drizzle/) so the database is ready before the new code goes live, on two kinds of build only:
# - production (VERCEL_ENV=production) of branch main: the production database. A production build
#   of any other branch fails here, before touching the database (vercel-ignore-build.sh skips it first);
# - staging: a Preview build of the staging branch whose environment sets
#   CARVOLF_DEPLOY=staging, which points DATABASE_URL at the staging database.
# Every other build skips. A failed migration fails the build, so the previous deployment keeps serving.
#
# Connection: Neon's direct (unpooled) URL. The Neon integration sets DATABASE_URL_UNPOOLED; a
# DATABASE_URL_DIRECT set by hand also works. Failing both, the direct host is the pooled
# DATABASE_URL's host without "-pooler" (Neon's naming). Nothing here prints a URL.
set -eu

if [ "${VERCEL_ENV:-}" = "production" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "main" ]; then
  target=production
elif [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "migrate: production build of branch ${VERCEL_GIT_COMMIT_REF:-unset}, not main; refusing to touch the production database" >&2
  exit 1
elif [ "${VERCEL_ENV:-}" = "preview" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "staging" ] && [ "${CARVOLF_DEPLOY:-}" = "staging" ]; then
  target=staging
else
  echo "migrate: not production or the staging branch (VERCEL_ENV=${VERCEL_ENV:-unset}), skipping"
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

echo "migrate: applying pending migrations to the $target database (connection from $source)"
DATABASE_URL="$url" npx drizzle-kit migrate
echo "migrate: done"
