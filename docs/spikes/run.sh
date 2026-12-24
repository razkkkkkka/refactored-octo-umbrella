#!/usr/bin/env bash
# Runs the spike in a throwaway database. It also creates four cluster-wide roles that stay behind, so use a disposable server. Uses PGHOST/PGPORT/PGUSER; needs a role that can create databases.
set -euo pipefail
cd "$(dirname "$0")"
DB=bcos_spike_$$
createdb "$DB"; trap 'dropdb --force "$DB"' EXIT
q() { psql -X -q -At -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
for f in 00_harness 01_tenancy 02_booking 03_assertions; do q -f "$f.sql"; done

A1=00000000-0000-0000-0000-0000000000a1; OWNER=00000000-0000-0000-0000-000000000001; R1=00000000-0000-0000-0000-0000000000c1; R2=00000000-0000-0000-0000-0000000000c2
tmp=$(mktemp -d)
# 40 clients want the same practitioner+room slot, naming the resources in opposite orders.
for i in $(seq 40); do
  if (( i % 2 )); then o="'$R1','$R2'"; else o="'$R2','$R1'"; fi
  psql -X -q -d "$DB" -c "begin; set local session authorization clinic_app; set local role authenticated; set local request.jwt.claim.sub = '$OWNER'; select app.allocate('$A1', array[$o]::uuid[], '[2027-02-01 09:00+00,2027-02-01 10:00+00)', gen_random_uuid(), 'appointment'); commit" >/dev/null 2>"$tmp/$i" &
done; wait || true
won=$(q -c "select count(distinct booking_ref) from resource_allocations where during && '[2027-02-01 09:00+00,2027-02-01 10:00+00)'")
refused=$(cat "$tmp"/* | grep -c no_double_booking || true); dead=$(cat "$tmp"/* | grep -ci deadlock || true)
[[ $won == 1 && $refused == 39 && $dead == 0 ]] || { echo "FAIL: race won=$won refused=$refused deadlocks=$dead"; cat "$tmp"/* | sort | uniq -c; exit 1; }
echo "ok - 40 simultaneous bookings for one slot: 1 won, 39 refused, 0 deadlocks"
