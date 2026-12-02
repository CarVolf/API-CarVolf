#!/bin/sh
# Netlify build for development (netlify.toml → build.command). No migrations here: the garage
# site (CVBMS-Garage) applies them to the shared development database.
#
# Guards, so this never reaches production:
# - refuses any branch other than development (the ignore command should already skip them);
# - refuses unless CARVOLF_DEPLOY=development is set in the Netlify site's environment, which
#   is only ever set there, next to the development DATABASE_URL.
set -eu

if [ "${BRANCH:-}" != "development" ]; then
  echo "netlify-build: branch ${BRANCH:-unset} is not development; refusing to build" >&2
  exit 1
fi
if [ "${CARVOLF_DEPLOY:-}" != "development" ]; then
  echo "netlify-build: CARVOLF_DEPLOY must be development in this site's environment; refusing to build" >&2
  exit 1
fi

npx next build
