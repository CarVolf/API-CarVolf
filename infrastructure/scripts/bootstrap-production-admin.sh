#!/bin/sh
# First-time production setup, run by a person on a trusted machine, after the first production
# build of garage-carvolf has migrated the database:
#
#   sh infrastructure/scripts/bootstrap-production-admin.sh
#
# Loads master data and creates the first CarVolf Super Admin (apps/garage/scripts/bootstrap-production.ts).
# The one-time set-password link is printed here only; open it yourself and don't paste it anywhere.
# The production database URL is held in a shell variable only and never printed.
#
# Connection: the direct (unpooled) URL of the production branch, from the Neon CLI (neonctl, signed
# in to the account that owns the project). Vercel can't supply it: DATABASE_URL there is a Sensitive
# variable, which `vercel env pull` returns as the placeholder "[SENSITIVE]". Override the target with
# NEON_PROJECT_ID, NEON_BRANCH, NEON_ROLE and NEON_DATABASE. Defaults: Neon db-carvolf (quiet-cherry-82250960,
# Singapore), branch main, production since 15 Dec 2026.
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
project=${NEON_PROJECT_ID:-quiet-cherry-82250960}
branch=${NEON_BRANCH:-main}
role=${NEON_ROLE:-neondb_owner}
database=${NEON_DATABASE:-neondb}

command -v neonctl >/dev/null 2>&1 || { echo "neonctl not found. Install the Neon CLI and run 'neonctl auth' with the account that owns $project."; exit 1; }

printf 'Super Admin email: '; read -r email
printf 'Super Admin full name: '; read -r name
[ -n "$email" ] && [ -n "$name" ] || { echo "Email and name are both required."; exit 1; }

url=$(neonctl connection-string "$branch" --project-id "$project" --role-name "$role" \
  --database-name "$database" --ssl require 2>/dev/null) || url=
case "$url" in
  postgres://*|postgresql://*) ;;
  *) echo "Couldn't get the connection string for branch $branch of Neon project $project. Check 'neonctl me' is the account that owns it."; exit 1 ;;
esac
case "$url" in
  *-pooler.*) echo "Neon returned a pooled URL; migrations and this script need the direct one."; exit 1 ;;
esac
echo "Using Neon project $project, branch $branch, database $database."

cd "$root/apps/garage"
# BETTER_AUTH_SECRET only has to pass validation here: the invite token is a plain SHA-256 hash.
# APP_SURFACE and GARAGE_APP_URL satisfy the production checks in src/env.ts; the link opens on the console.
APP_SURFACE=console GARAGE_APP_URL=https://garage.carvolf.com \
DATABASE_URL="$url" BETTER_AUTH_SECRET="$(openssl rand -base64 32)" BETTER_AUTH_URL=https://volfconsole.carvolf.com \
NODE_ENV=production NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 \
  node_modules/.bin/tsx --conditions=react-server scripts/bootstrap-production.ts --email "$email" --name "$name" 2>&1 \
  | grep -vE 'SECURITY WARNING|sslmode|libpq|pg-connection|trace-warnings|To prepare|If you want|See https://www.postgresql'
