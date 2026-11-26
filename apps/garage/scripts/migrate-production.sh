#!/bin/sh
# Apply pending migrations (drizzle/) to the production database.
# Asks for Neon's DIRECT connection string (no "-pooler" in the host). Nothing is echoed or saved.
# Usage, from the CarVolf folder:  sh scripts/migrate-production.sh
set -eu
cd "$(dirname "$0")/.."

printf 'Paste the Neon DIRECT connection string (input hidden), then press Enter: '
stty -echo 2>/dev/null || true
IFS= read -r url
stty echo 2>/dev/null || true
printf '\n'

case "$url" in
  postgres://*|postgresql://*) ;;
  *) echo "That isn't a Postgres URL. Copy it from Neon → Connect (Connection pooling off)."; exit 1 ;;
esac
case "$url" in
  *-pooler*) echo "That's the pooled URL. Turn off \"Connection pooling\" in Neon → Connect and copy again."; exit 1 ;;
esac
case "$url" in
  *localhost*|*127.0.0.1*) echo "That's a local database, not production."; exit 1 ;;
esac

echo "Applying pending migrations to production…"
DATABASE_URL="$url" npx drizzle-kit migrate
