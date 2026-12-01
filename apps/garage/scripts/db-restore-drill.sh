#!/usr/bin/env bash
# Restore drill: restore a backup into an EMPTY scratch database, apply migrations, run the
# verification query set (scripts/db-verify.ts) and print PASS/FAIL. Never point SCRATCH_DATABASE_URL
# at production or at anything you can't drop.
#
# From a pg_dump file (scripts/db-backup.sh):
#   SCRATCH_DATABASE_URL=<empty db> scripts/db-restore-drill.sh .data/backups/cvgarage-<stamp>.dump[.gpg]
#
# From Neon point-in-time restore: create a branch at the timestamp in the Neon console
# (Branches → Create branch → "Point in time"), or with the Neon CLI:
#   neonctl branches create --name drill-<date> --parent <timestamp or branch@timestamp>   (check `neonctl branches create --help` for the exact form)
# then run this script with the branch's direct connection string and no file:
#   SCRATCH_DATABASE_URL=<branch url> scripts/db-restore-drill.sh --neon-branch
# and delete the branch afterwards (it holds production PII).
#
# No pg_restore? Use the Node path: npx tsx scripts/db-restore-drill.ts --from <file.ndjson.gz> --target <url>
set -euo pipefail

scratch="${SCRATCH_DATABASE_URL:-}"
if [[ -z "$scratch" ]]; then
  echo "Set SCRATCH_DATABASE_URL to an empty scratch database." >&2
  exit 2
fi
arg="${1:-}"
if [[ -z "$arg" ]]; then
  echo "Usage: scripts/db-restore-drill.sh <dump file> | --neon-branch" >&2
  exit 2
fi

started=$(date +%s)
manifest=""
if [[ "$arg" == "--neon-branch" ]]; then
  echo "Neon branch mode: the branch already holds the restored data."
else
  command -v pg_restore >/dev/null || { echo "pg_restore not found; use scripts/db-restore-drill.ts instead." >&2; exit 2; }
  file="$arg"
  manifest="${file%.gpg}.manifest.json"
  if [[ "$file" == *.gpg ]]; then
    plain="$(mktemp -t cvgarage-drill.XXXXXX)"
    trap 'rm -f "$plain"' EXIT
    gpg --batch --yes --output "$plain" --decrypt "$file"
    file="$plain"
  fi
  tables=$(npx tsx -e "const pg=require('pg');const c=new pg.Client({connectionString:process.env.SCRATCH_DATABASE_URL});c.connect().then(()=>c.query(\"select count(*)::int n from information_schema.tables where table_schema='public'\")).then(r=>{console.log(r.rows[0].n);return c.end()})")
  if [[ "$tables" != "0" ]]; then
    echo "Scratch database is not empty ($tables tables). Use a fresh database." >&2
    exit 2
  fi
  echo "Restoring $arg"
  pg_restore --no-owner --no-acl --exit-on-error --jobs=4 --dbname="$scratch" "$file"
fi

echo "Applying pending migrations"
DATABASE_URL="$scratch" npx drizzle-kit migrate

echo "Verification"
if [[ -n "$manifest" && -f "$manifest" ]]; then
  npx tsx scripts/db-verify.ts --target "$scratch" --manifest "$manifest"
else
  npx tsx scripts/db-verify.ts --target "$scratch"
fi
echo "Drill time: $(( $(date +%s) - started ))s"
