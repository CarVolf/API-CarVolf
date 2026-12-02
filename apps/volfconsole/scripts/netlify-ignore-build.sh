#!/bin/sh
# Netlify "ignore" command (netlify.toml → build.ignore). Exit 0 skips the build, exit 1 builds.
# Netlify is the pre-production host: only the pre-production branch builds. main deploys to
# Vercel, and deploy previews of pull requests would run against the same test database.
# A pre-production push then builds only when apps/volfconsole, a shared package or the workspace files
# changed (infrastructure/scripts/app-changed.sh).
echo "ignore-build: CONTEXT=${CONTEXT:-unset} BRANCH=${BRANCH:-unset}"
if [ "${BRANCH:-}" != "pre-production" ]; then
  echo "ignore-build: not pre-production, skipping"
  exit 0
fi
root=$(git rev-parse --show-toplevel)
if sh "$root/infrastructure/scripts/app-changed.sh" apps/volfconsole "${CACHED_COMMIT_REF:-}" "${COMMIT_REF:-HEAD}"; then
  echo "ignore-build: pre-production, building"
  exit 1
fi
echo "ignore-build: pre-production, but nothing this app uses changed; skipping"
exit 0
