#!/usr/bin/env bash
# Executa as migrações + testes de banco num PostgreSQL local descartável.
set -euo pipefail
PSQL="psql -v ON_ERROR_STOP=1 -q -X --set=client_min_messages=warning -h ${PGHOST:-/tmp/pg} -p ${PGPORT:-5433} -U postgres"
DIR="$(cd "$(dirname "$0")" && pwd)"
$PSQL -c "drop database if exists oryon_test" -c "create database oryon_test"
$PSQL -d oryon_test -f "$DIR/00_supabase_stub.sql"
for f in "$DIR"/../../supabase/migrations/*.sql; do $PSQL -d oryon_test -f "$f"; done
$PSQL -d oryon_test -f "$DIR/10_db_tests.sql"
