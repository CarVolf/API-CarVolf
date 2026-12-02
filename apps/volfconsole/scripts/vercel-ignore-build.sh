#!/bin/sh
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand). Exit 1 builds, exit 0 skips.
# Only production (the main branch) builds: the Neon integration gives Preview the live
# DATABASE_URL, so a preview would read and write real garage data (docs/operations/runbook.md).
# Production then builds only when apps/volfconsole, a shared package or the workspace files changed
# (infrastructure/scripts/app-changed.sh).
echo "ignore-build: VERCEL_ENV=${VERCEL_ENV:-unset} VERCEL_GIT_COMMIT_REF=${VERCEL_GIT_COMMIT_REF:-unset}"
if [ "$VERCEL_ENV" != "production" ] && [ "$VERCEL_GIT_COMMIT_REF" != "main" ]; then
  echo "ignore-build: not production, skipping"
  exit 0
fi
root=$(git rev-parse --show-toplevel)
if sh "$root/infrastructure/scripts/app-changed.sh" apps/volfconsole "${VERCEL_GIT_PREVIOUS_SHA:-}"; then
  echo "ignore-build: production, building"
  exit 1
fi
echo "ignore-build: production, but nothing this app uses changed; skipping"
exit 0
