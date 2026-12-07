#!/usr/bin/env bash
# GM-52: data backup of one Supabase project. The schema is NOT dumped: it comes from supabase/migrations at the commit
# that was deployed, and gm52_restore.sh loads this file into a project that already has those migrations applied.
#   DB_URL=<session pooler url> scripts/gm52_backup.sh backup.sql
set -euo pipefail
: "${DB_URL:?set DB_URL}"
out="${1:?usage: DB_URL=... gm52_backup.sh <output.sql>}"
# Every application schema is gm* (gm06_canonical, gm*_private) or dish*, plus public.
APP_SCHEMAS=(--schema=public --schema='gm*' --schema='dish*')
# Read first: inside a printf argument a failed query would not stop the script.
migrations="$(psql "${DB_URL}" -v ON_ERROR_STOP=1 -qAtc "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations")"
test -n "${migrations}"
{
  printf -- '-- GM-52 data backup. Applied migrations: %s\n' "${migrations}"
  # pg_dump ignores --schema when --table is given, hence two runs. identities are needed to sign in with email again.
  pg_dump "${DB_URL}" --data-only --no-owner --no-privileges --table=auth.users --table=auth.identities
  pg_dump "${DB_URL}" --data-only --no-owner --no-privileges "${APP_SCHEMAS[@]}"
} > "${out}"
test -s "${out}"
