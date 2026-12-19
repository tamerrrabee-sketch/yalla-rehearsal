#!/usr/bin/env bash
# Runs the Yalla database security tests on a throwaway local Postgres 16.
# Usage: PGPORT=54329 PGHOST=/tmp supabase/tests/run_local.sh
# Steps: fresh DB -> Supabase stand-in -> schema.sql -> v7 -> a few v7-era rows -> Phase 1 migration
#        -> tests -> rollback -> migration again (proves the rollback and re-apply both work).
set -euo pipefail
# This harness drops and recreates a database. Never allow a remote target.
case ${PGHOST:-localhost} in
  localhost|127.0.0.1|::1|/*) ;;
  *) echo 'Refusing to run database tests against a non-local PGHOST.' >&2; exit 2;;
esac
if [[ -n ${PGHOSTADDR:-} || -n ${PGSERVICE:-} ]]; then
  echo 'Unset PGHOSTADDR and PGSERVICE before running local tests.' >&2; exit 2
fi
cd "$(dirname "$0")/../.."
DB=yalla_test
P="psql -X -q -v ON_ERROR_STOP=1 -U postgres"
setup() {
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d $DB -f supabase/tests/supabase_shim.sql
$P -d $DB -f supabase/schema.sql
$P -d $DB -f supabase/v7_providers.sql
# rows as they exist before Phase 1 (plain code, private provider email, an unverified review)
$P -d $DB <<'SQL'
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000aa', 'old@test.local', now());
update public.providers set login_email = 'oldguide@test.local', ntfy_topic = 'old-topic-123456' where id = 'ahmed';
insert into public.bookings (id, user_id, kind, provider_id, total_egp, start_code, status)
  values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000aa', 'guide', 'ahmed', 5, '4321', 'confirmed');
insert into public.reviews (user_id, provider_id, stars) values ('00000000-0000-0000-0000-0000000000aa', 'ahmed', 1);
SQL
}
setup
migrate() { for f in supabase/migrations/*.sql; do $P -d $DB -f "$f"; done; }
echo "== apply migrations"; migrate
echo "== apply again (must be safe to re-run)"; migrate
$P -d $DB -Atc "select 'migrated: private rows=' || (select count(*) from public.provider_private) || ', hashed codes=' || (select count(*) from public.booking_secrets) || ', hidden reviews=' || (select count(*) from public.reviews where status='hidden')"
echo "== tests"; $P -d $DB -f supabase/tests/phase1_security_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase1b_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_services_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_slots_test.sql 2>&1 | grep -E "PASSED|ERROR"; bash supabase/tests/phase4_slots_race.sh "$DB"; $P -d $DB -f supabase/tests/phase4_documents_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_approval_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_commission_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_kinds_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_journal_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_tips_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_team_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase7_delete_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase10_ratings_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase10_chat_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/chat_client_ids_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/chat_history_pages_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase11_test.sql 2>&1 | grep -E "PASSED|ERROR"
$P -d $DB -f supabase/tests/sos_dispatch_status_test.sql
$P -d $DB -f supabase/tests/sos_alert_state_test.sql 2>&1 | grep -E "PASSED|ERROR"
echo "== populated SOS history upgrade (retest H3)"; bash supabase/tests/sos_history_upgrade.sh
echo "== populated chat reference rollback (sprint 4)"; bash supabase/tests/chat_identity_rollback.sh
echo "== fresh DB: migrate, roll back, migrate again, test"; setup
migrate
# the chat-reference removal refuses without explicit confirmation (it is not an app rollback); the full rollback test confirms it
RM="-c yalla.chat_identity_removal=archive-and-remove"
echo "== rollback (newest first)"; for f in $(ls supabase/rollbacks/*.down.sql | sort -r); do PGOPTIONS="$RM" $P -d $DB -f "$f"; done
$P -d $DB -Atc "select 'after rollback: providers.login_email for ahmed=' || coalesce((select login_email from public.providers where id='ahmed'),'NULL')"
echo "== re-apply after rollback"; migrate
echo "== tests again"; $P -d $DB -f supabase/tests/phase1_security_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase1b_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_services_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_slots_test.sql 2>&1 | grep -E "PASSED|ERROR"; bash supabase/tests/phase4_slots_race.sh "$DB"; $P -d $DB -f supabase/tests/phase4_documents_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_approval_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_commission_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_kinds_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_journal_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_tips_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_team_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase7_delete_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase10_ratings_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase10_chat_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/chat_client_ids_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/chat_history_pages_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase11_test.sql 2>&1 | grep -E "PASSED|ERROR"
$P -d $DB -f supabase/tests/sos_dispatch_status_test.sql
$P -d $DB -f supabase/tests/sos_alert_state_test.sql 2>&1 | grep -E "PASSED|ERROR"
echo "== fresh DB: migrate, roll back only the newest migration, earlier tests still pass"; setup
migrate
PGOPTIONS="$RM" $P -d $DB -f "$(ls supabase/rollbacks/*.down.sql | sort | tail -1)"
$P -d $DB -f supabase/tests/phase1_security_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase1b_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_services_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_slots_test.sql 2>&1 | grep -E "PASSED|ERROR"; bash supabase/tests/phase4_slots_race.sh "$DB"; $P -d $DB -f supabase/tests/phase4_documents_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_approval_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_commission_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase4_kinds_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_journal_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_tips_test.sql 2>&1 | grep -E "PASSED|ERROR"; $P -d $DB -f supabase/tests/phase6_loyalty_team_test.sql 2>&1 | grep -E "PASSED|ERROR"
echo DONE
