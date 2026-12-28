#!/usr/bin/env bash
# Runs tests/db on a new, empty Postgres that is deleted afterwards. It never
# uses DATABASE_URL, so it cannot reach a real database.
set -euo pipefail

# The live shop runs Postgres 18: the same one is used when it is installed.
for dir in /opt/homebrew/opt/postgresql@18/bin /usr/local/opt/postgresql@18/bin /usr/lib/postgresql/18/bin; do
  if [ -z "${PG_BIN:-}" ] && [ -x "$dir/initdb" ]; then PG_BIN="$dir"; fi
done
bin="${PG_BIN:-$(dirname "$(command -v initdb || true)")}"
[ -x "$bin/initdb" ] || { echo "Postgres is not installed (or set PG_BIN)." >&2; exit 1; }

dir="$(mktemp -d /tmp/shabes-db.XXXXXX)"
trap '"$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT

"$bin/initdb" --version
"$bin/initdb" -D "$dir/data" -U test -A trust --no-sync >/dev/null
# Unix socket only: nothing listens on the network.
"$bin/pg_ctl" -D "$dir/data" -w -o "-k $dir -c listen_addresses='' -c fsync=off" -l "$dir/log" start >/dev/null

unset DATABASE_URL
TEST_PG_SOCKET="$dir" npx vitest run --config vitest.db.config.ts "$@"
