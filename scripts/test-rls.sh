#!/usr/bin/env bash
# Runs the migration + RLS checks on a throwaway local Postgres (needs postgresql server binaries).
# Usage: scripts/test-rls.sh   (PG_BIN defaults to /usr/lib/postgresql/17/bin)
set -euo pipefail
PG_BIN="${PG_BIN:-/usr/lib/postgresql/17/bin}"
DIR="$(mktemp -d)"; PORT="${PORT:-5498}"
trap '"$PG_BIN/pg_ctl" -D "$DIR/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PG_BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"$PG_BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" start >/dev/null
sleep 1
P=(psql -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -c "create database t"
cd "$(dirname "$0")/.."
"${P[@]}" -d t -f supabase/tests/supabase_shim.sql
for f in supabase/migrations/*.sql; do "${P[@]}" -d t -f "$f" 2>/dev/null; done
"${P[@]}" -d t -f supabase/tests/rls_test.sql 2>&1 | grep -E "ok:|FAIL|PASSED|ERROR"
