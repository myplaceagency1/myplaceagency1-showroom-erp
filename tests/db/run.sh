#!/usr/bin/env bash
# بيشغّل كل الـ migrations على Postgres فاضي وبعدها اختبارات العزل والصلاحيات. محتاج PGHOST/PGPORT/PGUSER.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${TEST_DB:-showroom_test}
run() { psql -d "$DB" -q -v ON_ERROR_STOP=1 "$@"; }
psql -d postgres -qc "drop database if exists $DB" -c "create database $DB"
for r in anon authenticated "service_role bypassrls"; do psql -d postgres -qc "do \$\$ begin create role $r; exception when duplicate_object then null; end \$\$"; done
run -f tests/db/00_supabase_stub.sql
run -c "alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated; grant usage on schema public, auth to anon, authenticated"
for f in supabase/migrations/*.sql; do PGOPTIONS="-c client_min_messages=warning" run -f "$f"; done
for f in tests/db/0[1-9]*.sql; do
  set +e
  run -o /dev/null -f "$f" 2>&1 | grep -E "ok:|FAIL|ERROR" | sed 's/^.*NOTICE:  //'
  [ "${PIPESTATUS[0]}" -eq 0 ] || exit 1
  set -e
done
