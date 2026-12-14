#!/bin/sh
# banco limpo + testes de regras + testes no navegador
set -e
cd "$(dirname "$0")/.."
node scripts/build.mjs
sh tests/db.sh >/dev/null
PGHOST=/tmp PGPORT=54329 psql -U postgres -d pauta -f tests/db_test.sql 2>&1 | sed "s/^psql:[^ ]* //"
sh tests/db.sh >/dev/null
tsx tests/e2e.ts
