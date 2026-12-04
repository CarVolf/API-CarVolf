#!/bin/sh
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand). Exit 1 builds, exit 0 skips.
# Two things build, and nothing else:
# - production: the main branch (VERCEL_ENV=production), on both projects;
# - staging: Preview builds of the staging branch, only on a project whose Preview
#   environment for that branch sets CARVOLF_DEPLOY=staging (both garage-carvolf and
#   volfconsole-carvolf, which also builds apps/garage). That environment points at the
#   staging database (Neon branch staging), never production. Delete the variable on a
#   project to stop hosting its staging.
# Any other preview (pull requests, other branches) is skipped: it would get no database.
# A build then happens only when apps/garage, a shared package or the workspace files changed
# (infrastructure/scripts/app-changed.sh), or when the same commit is redeployed on purpose.
echo "ignore-build: VERCEL_ENV=${VERCEL_ENV:-unset} VERCEL_GIT_COMMIT_REF=${VERCEL_GIT_COMMIT_REF:-unset} CARVOLF_DEPLOY=${CARVOLF_DEPLOY:-unset}"
if [ "${VERCEL_ENV:-}" = "production" ]; then
  kind=production
elif [ "${VERCEL_ENV:-}" = "preview" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "staging" ] && [ "${CARVOLF_DEPLOY:-}" = "staging" ]; then
  kind=staging
else
  echo "ignore-build: neither production nor the staging branch on a staging-enabled project, skipping"
  exit 0
fi
# A redeploy of the commit already deployed (Vercel's Redeploy, `vercel redeploy`) is someone
# asking for a rebuild, usually to pick up a changed environment variable: always build it.
if [ -n "${VERCEL_GIT_COMMIT_SHA:-}" ] && [ "${VERCEL_GIT_COMMIT_SHA}" = "${VERCEL_GIT_PREVIOUS_SHA:-}" ]; then
  echo "ignore-build: $kind, redeploy of the same commit, building"
  exit 1
fi
root=$(git rev-parse --show-toplevel)
if sh "$root/infrastructure/scripts/app-changed.sh" apps/garage "${VERCEL_GIT_PREVIOUS_SHA:-}"; then
  echo "ignore-build: $kind, building"
  exit 1
fi
echo "ignore-build: $kind, but nothing this app uses changed; skipping"
exit 0
