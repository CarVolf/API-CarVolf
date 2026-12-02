#!/bin/sh
# Did anything that app depends on change between two commits?
#   app-changed.sh <app dir relative to repo root> <base sha> [head sha]
# Exit 0: changed (build). Exit 1: unchanged (skip). Exit 0 too when the base is unknown or
# missing from the clone (first deploy, shallow clone): building when unsure is the safe side.
# "Depends on" = the app's own folder, every shared package, and the root workspace files.
# Shared packages are listed as a whole rather than per-app on purpose: a solo-sized repo does
# not need Turborepo's graph here, and over-building is cheaper than a missed deploy.
set -u
app="$1"; base="${2:-}"; head="${3:-HEAD}"
root=$(git rev-parse --show-toplevel)
if [ -z "$base" ] || ! git -C "$root" cat-file -e "$base^{commit}" 2>/dev/null; then
  echo "app-changed: no usable base commit; assuming $app changed"
  exit 0
fi
if git -C "$root" diff --quiet "$base" "$head" -- "$app" packages package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .npmrc .nvmrc; then
  echo "app-changed: nothing under $app, packages/ or the workspace files changed since $base"
  exit 1
fi
echo "app-changed: $app or a shared dependency changed since $base"
exit 0
