#!/usr/bin/env bash
# Logical backup of the CarVolf Garage database with pg_dump (custom format), plus a manifest
# (row counts, latest invoice/payment) for the restore drill. Provider-neutral: Neon's
# point-in-time restore is the first line of defence; this is the copy that lives outside Neon.
#
#   BACKUP_DATABASE_URL=<direct, read-only role preferred> scripts/db-backup.sh [out-dir]
#
# Optional: BACKUP_GPG_RECIPIENT=<key id> encrypts the dump with gpg and removes the plaintext.
# Without it, store the file only on encrypted storage (e.g. S3 with SSE-KMS, private bucket,
# lifecycle expiry). The dump contains customer PII (names, phones, addresses, vehicles).
#
# Needs pg_dump with a major version >= the server's (Neon: check `select version()`).
# Runs from any directory; a relative out-dir is taken from where you are (default apps/garage/.data/backups).
set -euo pipefail

url="${BACKUP_DATABASE_URL:-}"
if [[ -z "$url" ]]; then
  echo "Set BACKUP_DATABASE_URL (use the direct, unpooled connection string)." >&2
  exit 2
fi
command -v pg_dump >/dev/null || { echo "pg_dump not found. Install the PostgreSQL client tools, or use: npx tsx scripts/db-restore-drill.ts" >&2; exit 2; }

garage="$(cd "$(dirname "$0")/.." && pwd)"
out_dir="${1:-$garage/.data/backups}"  # .data is gitignored; never write dumps inside the repo elsewhere
mkdir -p "$out_dir"
out_dir="$(cd "$out_dir" && pwd)"
cd "$garage"
# Node gives each IPv4/IPv6 address 250 ms by default, too short from India to Neon in US East.
case " ${NODE_OPTIONS:-} " in
  *--network-family-autoselection-attempt-timeout*) ;;
  *) export NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--network-family-autoselection-attempt-timeout=3000" ;;
esac
chmod 700 "$out_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$out_dir/cvgarage-$stamp.dump"

echo "Dumping to $file"
# --no-owner/--no-acl: restorable into any database and role (scratch, a new Neon project).
pg_dump --format=custom --compress=9 --no-owner --no-acl --file="$file" "$url"
npx tsx scripts/db-verify.ts --target "$url" --write-manifest "$file.manifest.json"

if [[ -n "${BACKUP_GPG_RECIPIENT:-}" ]]; then
  gpg --batch --yes --recipient "$BACKUP_GPG_RECIPIENT" --output "$file.gpg" --encrypt "$file"
  rm -f "$file"
  file="$file.gpg"
fi

if command -v shasum >/dev/null; then sum="$(shasum -a 256 "$file" | cut -d' ' -f1)"; else sum="$(sha256sum "$file" | cut -d' ' -f1)"; fi
echo "$sum  $(basename "$file")" > "$file.sha256"
echo "Done: $file ($(du -h "$file" | cut -f1)), sha256 $sum"
