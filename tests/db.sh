#!/bin/sh
# Sobe um PostgreSQL local descartável e aplica o schema.  Uso: sh tests/db.sh
set -e
B=${PGBIN:-/usr/lib/postgresql/16/bin}
D=/tmp/pauta-pg
ROOT=$(cd "$(dirname "$0")/.." && pwd)
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$1"; else sh -c "$1"; fi; }
run "$B/pg_ctl -D $D stop -m immediate" >/dev/null 2>&1 || true
rm -rf $D; mkdir -p $D; [ "$(id -u)" = 0 ] && chown postgres $D
run "$B/initdb -D $D -A trust -U postgres" >/dev/null
run "$B/pg_ctl -D $D -o '-p 54329 -k /tmp' -l $D/log start" >/dev/null
export PGHOST=/tmp PGPORT=54329 PGUSER=postgres
psql -q -c "create database pauta"
psql -q -d pauta -v ON_ERROR_STOP=1 -f "$ROOT/tests/supabase_stub.sql"
psql -q -d pauta -v ON_ERROR_STOP=1 -f "$ROOT/supabase/01_schema.sql"
echo "banco pronto"
