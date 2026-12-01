#!/bin/sh
# Netlify build for pre-production (netlify.toml → build.command). No migrations here: the garage
# site (CVBMS-Garage) applies them to the shared pre-production database.
#
# Guards, so this never reaches production:
# - refuses any branch other than pre-production (the ignore command should already skip them);
# - refuses unless CARVOLF_DEPLOY=pre-production is set in the Netlify site's environment, which
#   is only ever set there, next to the pre-production DATABASE_URL.
set -eu

if [ "${BRANCH:-}" != "pre-production" ]; then
  echo "netlify-build: branch ${BRANCH:-unset} is not pre-production; refusing to build" >&2
  exit 1
fi
if [ "${CARVOLF_DEPLOY:-}" != "pre-production" ]; then
  echo "netlify-build: CARVOLF_DEPLOY must be pre-production in this site's environment; refusing to build" >&2
  exit 1
fi

npx next build
