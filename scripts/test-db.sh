#!/usr/bin/env bash
# Applies every migration to an empty Postgres and runs the access-rule tests.
# Usage: DATABASE_URL=postgres://postgres@localhost/empty_db pnpm test:db
set -euo pipefail
cd "$(dirname "$0")/.."
for f in tests/db/00_supabase_stub.sql supabase/migrations/*.sql tests/db/rls.test.sql; do
  echo "== $f"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f" > /dev/null
done
echo "Database tests passed."
