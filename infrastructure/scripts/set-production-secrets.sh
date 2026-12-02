#!/bin/sh
# Sets the production secrets on the Vercel projects cvbms-garage and cvbms-volfconsole.
# Run it yourself, once, from a trusted machine: nothing here is printed, logged or committed.
#
#   sh infrastructure/scripts/set-production-secrets.sh
#
# Generates fresh BETTER_AUTH_SECRET (one per app), LINK_SIGNING_SECRET (shared) and CRON_SECRET
# (garage), then asks for the Resend API key and sender address. Leave the Resend key empty to
# keep email switched off. DATABASE_URL and BLOB_READ_WRITE_TOKEN come from the connected Vercel
# stores and are not touched.
set -eu

TEAM=carvolf
command -v vercel >/dev/null || { echo "vercel CLI not found"; exit 1; }

put() { # project key value
  vercel env add "$2" --environment production --project "$1" --scope "$TEAM" \
    --value "$3" --sensitive --force --yes >/dev/null 2>&1 \
    && echo "  set $2 on $1" || { echo "  FAILED to set $2 on $1"; exit 1; }
}
rand() { openssl rand -base64 32 | tr -d '\n'; }

echo "Generating secrets"
link=$(rand)
put cvbms-garage BETTER_AUTH_SECRET "$(rand)"
put cvbms-volfconsole BETTER_AUTH_SECRET "$(rand)"
put cvbms-garage LINK_SIGNING_SECRET "$link"
put cvbms-volfconsole LINK_SIGNING_SECRET "$link"
put cvbms-garage CRON_SECRET "$(rand)"

printf '\nResend API key (input hidden; Enter to skip and keep email off): '
stty -echo; read -r resend; stty echo; echo
if [ -n "$resend" ]; then
  printf 'Sender address, e.g. CarVolf <no-reply@carvolf.com>: '
  read -r from
  put cvbms-garage RESEND_API_KEY "$resend"
  put cvbms-volfconsole RESEND_API_KEY "$resend"
  put cvbms-garage EMAIL_FROM "$from"
  put cvbms-volfconsole EMAIL_FROM "$from"
fi
unset resend link
echo "Done. Tell Claude the secrets are set."
