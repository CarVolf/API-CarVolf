#!/bin/sh
# First-time production setup, run by a person on a trusted machine, after the first production
# build of garage-carvolf has migrated the database:
#
#   sh infrastructure/scripts/bootstrap-production-admin.sh
#
# Loads master data and creates the first CarVolf Super Admin (apps/garage/scripts/bootstrap-production.ts).
# The one-time set-password link is printed here only; open it yourself and don't paste it anywhere.
# The production database URL is pulled into a private temporary file and deleted on exit.
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM
chmod 700 "$tmp"

printf 'Super Admin email: '; read -r email
printf 'Super Admin full name: '; read -r name
[ -n "$email" ] && [ -n "$name" ] || { echo "Email and name are both required."; exit 1; }

(cd "$tmp" && vercel link --project garage-carvolf --scope car-volf-bms --yes >/dev/null 2>&1 \
  && vercel env pull "$tmp/.env.production" --environment production --scope car-volf-bms --yes >/dev/null 2>&1)
url=$(grep -E '^DATABASE_URL_UNPOOLED=' "$tmp/.env.production" | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//')
[ -n "$url" ] || { echo "Couldn't read the production database URL from Vercel."; exit 1; }

cd "$root/apps/garage"
# BETTER_AUTH_SECRET only has to pass validation here: the invite token is a plain SHA-256 hash.
# APP_SURFACE and GARAGE_APP_URL satisfy the production checks in src/env.ts; the link opens on the console.
APP_SURFACE=console GARAGE_APP_URL=https://garage.carvolf.com \
DATABASE_URL="$url" BETTER_AUTH_SECRET="$(openssl rand -base64 32)" BETTER_AUTH_URL=https://volfconsole.carvolf.com \
NODE_ENV=production NODE_OPTIONS=--network-family-autoselection-attempt-timeout=3000 \
  node_modules/.bin/tsx --conditions=react-server scripts/bootstrap-production.ts --email "$email" --name "$name" 2>&1 \
  | grep -vE 'SECURITY WARNING|sslmode|libpq|pg-connection|trace-warnings|To prepare|If you want|See https://www.postgresql'
