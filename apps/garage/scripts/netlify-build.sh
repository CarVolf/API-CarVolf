#!/bin/sh
# Netlify build for development (netlify.toml → build.command): apply pending migrations to the
# development database, then build. A failed migration fails the build, so the previous
# deployment keeps serving.
#
# Guards, so this never reaches production:
# - refuses any branch other than development (the ignore command should already skip them);
# - refuses unless CARVOLF_DEPLOY=development is set in the Netlify site's environment, which
#   is only ever set there, next to the development DATABASE_URL.
# Only the garage site migrates (APP_SURFACE=garage), so two builds never race on one migration.
# Connection: Neon's direct (unpooled) URL, as in scripts/vercel-migrate.sh. Nothing here prints a URL.
set -eu

if [ "${BRANCH:-}" != "development" ]; then
  echo "netlify-build: branch ${BRANCH:-unset} is not development; refusing to build" >&2
  exit 1
fi
if [ "${CARVOLF_DEPLOY:-}" != "development" ]; then
  echo "netlify-build: CARVOLF_DEPLOY must be development in this site's environment; refusing to build" >&2
  exit 1
fi

if [ "${APP_SURFACE:-}" = "garage" ]; then
  url="${DATABASE_URL_UNPOOLED:-${DATABASE_URL_DIRECT:-}}"
  if [ -z "$url" ] && [ -n "${DATABASE_URL:-}" ]; then
    url=$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\././')
  fi
  if [ -z "$url" ]; then
    echo "netlify-build: no database URL; set DATABASE_URL (and optionally DATABASE_URL_UNPOOLED) to the development Neon branch (named pre-production)" >&2
    exit 1
  fi
  echo "netlify-build: applying pending migrations to the development database"
  DATABASE_URL="$url" npx drizzle-kit migrate
else
  echo "netlify-build: APP_SURFACE=${APP_SURFACE:-unset}, skipping migrations (the garage site migrates)"
fi

npx next build
