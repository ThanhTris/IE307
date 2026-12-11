#!/usr/bin/env bash
# GM-52: load a gm52_backup.sh file into an EMPTY project that already has the same migrations applied.
# One transaction: it either restores everything or changes nothing. Refuses a project that has users.
#   DB_URL=<session pooler url> scripts/gm52_restore.sh backup.sql
set -euo pipefail
: "${DB_URL:?set DB_URL}"
file="${1:?usage: DB_URL=... gm52_restore.sh <backup.sql>}"
query() { psql "${DB_URL}" -v ON_ERROR_STOP=1 -qAtc "$1"; }
users="$(query 'select count(*) from auth.users')"
if [ "${users}" != "0" ]; then echo "REFUSED: the target already has ${users} users" >&2; exit 1; fi
backup_migrations="$(sed -n '1s/^-- GM-52 data backup. Applied migrations: //p' "${file}")"
target_migrations="$(query "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations")"
if [ "${backup_migrations}" != "${target_migrations}" ]; then
  echo "REFUSED: migrations differ (backup ${backup_migrations:-unknown}; target ${target_migrations})" >&2; exit 1
fi
{
  # replica role: immutability and ownership triggers and foreign keys must not rewrite or reject the saved rows.
  # Migrations insert reference rows, so application tables are emptied first.
  cat <<'SQL'
set session_replication_role = replica;
do $restore$
declare tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ') into tables from pg_tables
   where schemaname = 'public' or schemaname like 'gm%' or schemaname like 'dish%';
  execute 'truncate table ' || tables || ' restart identity cascade';
end $restore$;
SQL
  cat "${file}"
} | psql "${DB_URL}" -v ON_ERROR_STOP=1 --single-transaction -q -o /dev/null -f -
echo "RESTORED"
