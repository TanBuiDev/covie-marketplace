#!/bin/bash
# Run ONLY in a disposable --rm --network none postgres/postgis fixture container.
set -euo pipefail
umask 077
[[ "${COVIE_V051_FIXTURE_ONLY:-}" == YES && -f /.dockerenv ]]
base=$(mktemp -d /tmp/covie-v051-host-fixture.XXXXXX)
src="$base/source"
dst="$base/clone"
chown postgres:postgres "$base"
pg=/usr/lib/postgresql/18/bin
if [ ! -x "$pg/initdb" ]; then pg="$(pg_config --bindir)"; fi
stop_owned() {
  for data in "$src" "$dst"; do
    if [ -f "$data/postmaster.pid" ]; then
      runuser -u postgres -- "$pg/pg_ctl" -D "$data" -m fast -w -t 30 stop >/dev/null
    fi
  done
}
trap stop_owned EXIT
for port in 5433 55351; do
  if "$pg/pg_isready" -h 127.0.0.1 -p "$port" >/dev/null; then
    echo 'Refusing existing database listener'; exit 1
  fi
done
for name in source clone; do
  pass="$base/$name.pass"
  printf '%s\n' "fixture-$name-v051" > "$pass"
  chown postgres:postgres "$pass"
  runuser -u postgres -- "$pg/initdb" -D "$base/$name" --username=postgres --auth-local=peer \
    --auth-host=scram-sha-256 --pwfile "$pass" --encoding=UTF8 --locale C.UTF-8 >/dev/null
  rm -f "$pass"
done
runuser -u postgres -- "$pg/pg_ctl" -D "$src" -l "$base/source.log" -w -t 30 -o "-p 5433 -h 127.0.0.1 -k $base" start >/dev/null
runuser -u postgres -- "$pg/pg_ctl" -D "$dst" -l "$base/clone.log" -w -t 30 -o "-p 55351 -h 127.0.0.1 -k $base" start >/dev/null
export PGHOST=127.0.0.1 PGUSER=postgres PGCONNECT_TIMEOUT=5
PGPASSWORD=fixture-source-v051 PGPORT=5433 PGDATABASE=postgres "$pg/createdb" covie_demo
PGPASSWORD=fixture-source-v051 PGPORT=5433 PGDATABASE=covie_demo "$pg/psql" -XAtq -v ON_ERROR_STOP=1 \
  -c "create extension postgis; create table fixture(id int primary key, data text); insert into fixture values(1,'preserved'),(2,'source');"
dump="$base/covie-v050.dump"
PGPASSWORD=fixture-source-v051 PGPORT=5433 PGDATABASE=covie_demo "$pg/pg_dump" --format=custom --compress=6 --no-owner --no-acl --file "$dump"
"$pg/pg_restore" --list "$dump" >/dev/null
sha256sum "$dump" >/dev/null
PGPASSWORD=fixture-clone-v051 PGPORT=55351 PGDATABASE=postgres "$pg/createdb" covie_v051_rehearsal_fixture
PGPASSWORD=fixture-clone-v051 PGPORT=55351 PGDATABASE=covie_v051_rehearsal_fixture "$pg/pg_restore" --exit-on-error --no-owner --no-acl --dbname covie_v051_rehearsal_fixture "$dump"
src_result="$(PGPASSWORD=fixture-source-v051 PGPORT=5433 PGDATABASE=covie_demo "$pg/psql" -XAtq -v ON_ERROR_STOP=1 -c "select string_agg(id::text||data,',' order by id) from fixture")"
dst_result="$(PGPASSWORD=fixture-clone-v051 PGPORT=55351 PGDATABASE=covie_v051_rehearsal_fixture "$pg/psql" -XAtq -v ON_ERROR_STOP=1 -c "select string_agg(id::text||data,',' order by id) from fixture")"
test "$src_result" = "$dst_result"
runuser -u postgres -- "$pg/pg_ctl" -D "$dst" -m fast -w -t 30 stop >/dev/null
test ! -f "$dst/postmaster.pid"
test -f "$src/postmaster.pid"
echo 'PASS: PG18 host-style two private loopback clusters, matching Locale/PostGIS, custom dump, SHA/list, restore equal, clone stopped, source still running'
