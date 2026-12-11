#!/usr/bin/env bash
# Runs the unit-of-work and dialect integration tests (ADR 0002 §12) on real Postgres, including
# the concurrency tests that PGlite can't run. Point it at a throwaway database: a Neon branch
# (schema only, never production) or a local Postgres.
#
#   TEST_DATABASE_URL='postgres://…' scripts/test-unit-of-work-postgres.sh
#
# The tests create and delete their own garages. Nothing else in the database is touched.
set -euo pipefail

url="${TEST_DATABASE_URL:-}"
if [[ -z "$url" || "$url" == *"…"* || "$url" != postgres* ]]; then
  echo "Set TEST_DATABASE_URL to the throwaway database's connection string first." >&2
  exit 1
fi
if [[ "$url" == *"-pooler"* ]]; then
  echo "Use the direct connection string, not the pooled one (-pooler in the host)." >&2
  exit 1
fi

host=$(printf '%s' "$url" | sed -E 's#^[a-z]+://[^@]*@([^/:?]+).*#\1#')
echo "Database host: $host"
read -r -p "Is this a throwaway test database (not production)? Type yes to continue: " answer
if [[ "$answer" != "yes" ]]; then
  echo "Stopped." >&2
  exit 1
fi

cd "$(dirname "$0")/.."
# Not CI: the suite fails, rather than skips, under CI when the database can't run transactions in parallel.
unset CI
TEST_DATABASE_URL="$url" npx vitest run --project integration \
  tests/integration/unit-of-work.test.ts \
  tests/integration/dialect.test.ts
