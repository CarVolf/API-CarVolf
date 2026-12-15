#!/usr/bin/env bash
# Decides which CI jobs a change needs, so a push only spends Actions minutes on what it can break.
#
# Inputs (env): EVENT (github.event_name), BASE and HEAD (commits to compare), APPS (JSON array of the
# app matrix entries, each with an "app" key), GITHUB_REPOSITORY and GH_TOKEN (to look up earlier runs).
# Outputs (to $GITHUB_OUTPUT, or stdout when run by hand):
#   matrix    {"include":[...]} — the app entries to run
#   apps      true when matrix is not empty (an empty matrix is an error in Actions)
#   packages  true to run the shared packages job
#   audit     true to run the dependency audit
#
# When in doubt it runs everything: a file it does not recognise counts as a change to every app.
set -euo pipefail

out() { echo "$1=$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"; }

emit() { # emit <app names JSON array | all> <packages> <audit> <reason>
  local matrix
  if [ "$1" = all ]; then
    matrix=$(jq -c '{include: .}' <<<"$APPS")
  else
    matrix=$(jq -c --argjson names "$1" '{include: [.[] | select(.app as $a | $names | index($a))]}' <<<"$APPS")
  fi
  echo "$4"
  echo "apps: $(jq -c '[.include[].app]' <<<"$matrix")  packages: $2  audit: $3"
  out matrix "$matrix"
  out apps "$(jq 'if (.include | length) > 0 then "true" else "false" end' -r <<<"$matrix")"
  out packages "$2"
  out audit "$3"
  exit 0
}

case "$EVENT" in
  # New advisories appear without any change here, so the audit also runs once a week on its own.
  schedule) emit '[]' false true "Weekly run: dependency audit only." ;;
  workflow_dispatch) emit all true true "Started by hand: running everything." ;;
esac

zero=0000000000000000000000000000000000000000
if [ -z "${BASE:-}" ] || [ "$BASE" = "$zero" ] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  emit all true true "No earlier commit to compare with (new branch or force push): running everything."
fi

# Merging a pull request that was already up to date with main lands exactly the tree its pull request
# run tested. If that run passed, testing the merge commit again on main only spends minutes.
if [ "$EVENT" = push ]; then
  read -r -a parents <<<"$(git rev-list --parents -n 1 "$HEAD")"
  if [ "${#parents[@]}" -eq 3 ] && [ "$(git rev-parse "$HEAD^{tree}")" = "$(git rev-parse "${parents[2]}^{tree}")" ]; then
    passed=$(gh run list -R "$GITHUB_REPOSITORY" --workflow ci.yml --event pull_request --commit "${parents[2]}" \
      --status success --json databaseId --jq length)
    if [ "$passed" -gt 0 ]; then
      emit '[]' false false "Merge of ${parents[2]}, which already passed CI on its pull request with this exact tree: nothing to run."
    fi
  fi
fi

if [ "$EVENT" = pull_request ]; then range="$BASE...$HEAD"; else range="$BASE..$HEAD"; fi
everything=false
audit=false
apps=()
while IFS= read -r f; do
  case "$f" in
    # Documentation, agent notes and operator scripts (run by hand, not by any build or test).
    *.md | docs/* | .claude/* | .gitignore | infrastructure/*) ;;
    # Lockfile and manifests: dependency versions may have moved.
    pnpm-lock.yaml | package.json | pnpm-workspace.yaml | .npmrc) everything=true; audit=true ;;
    apps/*/package.json) a=${f#apps/}; apps+=("${a%%/*}"); audit=true ;;
    packages/*/package.json) everything=true; audit=true ;;
    apps/*/*) a=${f#apps/}; apps+=("${a%%/*}") ;;
    # Shared packages, toolchain and CI config reach every app.
    *) everything=true ;;
  esac
done < <(git diff --no-renames --name-only "$range")

if [ "$everything" = true ]; then
  emit all true "$audit" "Shared code, tooling or an unrecognised file changed: running every app and the packages job."
fi
if [ "${#apps[@]}" -eq 0 ]; then
  names='[]'
else
  names=$(printf '%s\n' "${apps[@]}" | jq -R . | jq -sc 'unique')
  # An app folder with no matrix entry in APPS would otherwise pass with nothing tested.
  unknown=$(jq -rc --argjson names "$names" '[.[].app] as $known | $names - $known | join(", ")' <<<"$APPS")
  if [ -n "$unknown" ]; then
    echo "::error::apps/$unknown changed but has no entry in the APPS matrix in .github/workflows/ci.yml. Add one."
    exit 1
  fi
fi
emit "$names" false "$audit" "Only app files changed."
