#!/bin/sh
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand). Exit 1 builds, exit 0 skips.
# Only production (the main branch) builds: the Neon integration gives Preview the live
# DATABASE_URL, so a preview would read and write real garage data (docs/operations/runbook.md).
echo "ignore-build: VERCEL_ENV=${VERCEL_ENV:-unset} VERCEL_GIT_COMMIT_REF=${VERCEL_GIT_COMMIT_REF:-unset}"
if [ "$VERCEL_ENV" = "production" ] || [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then
  echo "ignore-build: production, building"
  exit 1
fi
echo "ignore-build: not production, skipping"
exit 0
