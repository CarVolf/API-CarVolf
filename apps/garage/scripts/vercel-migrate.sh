#!/bin/sh
# Runs before `next build` on Vercel (package.json "vercel-build"). It applies pending migrations
# (drizzle/) so the database is ready before the new code goes live, on two kinds of build only:
# - production (VERCEL_ENV=production) of branch main: the production database. A production build
#   of any other branch fails here, before touching the database (vercel-ignore-build.sh skips it first);
# - staging: a Preview build of the staging branch whose environment sets
#   CARVOLF_DEPLOY=staging, which points DATABASE_URL at the staging database.
# Every other build skips. A failed migration fails the build, so the previous deployment keeps serving.
#
# Connection: always the database the app reads at runtime, DATABASE_URL, with "-pooler" dropped
# from the host (Neon's direct endpoint). DATABASE_URL_UNPOOLED, DATABASE_URL_DIRECT and
# DATABASE_APP_URL are never used to migrate; if any of them names a different host or database
# than DATABASE_URL, the build fails. On 8 Dec 2026 a Neon store attached in Vercel set
# DATABASE_URL_UNPOOLED to another project, this script migrated that one, and production went
# down on the missing columns. Nothing here prints a URL.
#
# Both Vercel projects (garage and console) build this app against one database, and both migrate:
# on the Hobby plan their builds run one after the other, console first, so a console build that
# skipped migrating went live on the old schema. migrate-locked.mjs holds an advisory lock so two
# overlapping builds never migrate at once. check-schema-current.mjs then confirms the database
# has every migration this commit bundles, or fails the build.
set -eu
cd "$(dirname "$0")/.."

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

if [ -z "${DATABASE_URL:-}" ]; then
  echo "migrate: DATABASE_URL is not set in this build's environment" >&2
  exit 1
fi

# host/database of a Postgres URL, "-pooler" dropped, lowercased: what two URLs must share to be
# the same database. Role, password and parameters may differ.
db_target() {
  printf '%s' "$1" | sed -E 's#^[A-Za-z0-9+.-]+://([^@/]*@)?([^/:?]+)(:[0-9]+)?(/([^?]*))?.*$#\2/\5#' | sed 's/-pooler\././' | tr 'A-Z' 'a-z'
}
want=$(db_target "$DATABASE_URL")
for name in DATABASE_URL_UNPOOLED DATABASE_URL_DIRECT DATABASE_APP_URL; do
  eval "value=\${$name:-}"
  if [ -n "$value" ] && [ "$(db_target "$value")" != "$want" ]; then
    echo "migrate: $name names a different database than DATABASE_URL, the one the app reads. Remove it (or the Vercel storage integration that set it) or make it match; refusing to build" >&2
    exit 1
  fi
done
url=$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\././')

echo "migrate: applying pending migrations to the $target database (DATABASE_URL, pooler removed; project ${APP_SURFACE:-garage})"
DATABASE_URL="$url" node scripts/migrate-locked.mjs
DATABASE_URL="$url" node scripts/check-schema-current.mjs
echo "migrate: done"
