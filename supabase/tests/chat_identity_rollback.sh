#!/usr/bin/env bash
# Sprint 4: chat message references across rollback, on a POPULATED database (650 earlier rows in the thread).
# A visitor message and a team reply are committed with references whose answers are "lost". Then:
#   1 the supported rollback (older app only, schema kept): status finds both, retries store nothing new;
#   2 the removal script refuses without explicit confirmation;
#   3 confirmed removal + re-apply: references are restored and verified; status finds both; retries store nothing
#     new; no new notification or audit entry;
#   4 references lost without the archive (manual drop): status says 'unknown', never 'missing'.
# Fail-before: OLD_REF=<commit> runs the same steps with that commit's migration and removal script.
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres bash supabase/tests/chat_identity_rollback.sh
set -uo pipefail
case ${PGHOST:-localhost} in localhost|127.0.0.1|::1|/*) ;; *) echo 'Refusing a non-local PGHOST.' >&2; exit 2;; esac
cd "$(dirname "$0")/../.."
DB=yalla_chat_ids; P="psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d $DB"
UP=supabase/migrations/20261221_01_chat_client_ids.sql; DOWN=supabase/rollbacks/20261221_01_chat_client_ids.down.sql
if [[ -n ${OLD_REF:-} ]]; then T=$(mktemp -d); git show "$OLD_REF:$UP" > $T/up.sql; git show "$OLD_REF:$DOWN" > $T/down.sql; UP=$T/up.sql; DOWN=$T/down.sql; echo "(fail-before mode: $OLD_REF)"; fi
FAILS=0; ok() { echo "  ok   $1"; }; bad() { echo "  FAIL $1"; FAILS=$((FAILS+1)); }
expect() { [[ "$2" == "$3" ]] && ok "$1 ($2)" || bad "$1: got '$2', want '$3'"; }
psql -X -q -U postgres -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
$P -f supabase/tests/supabase_shim.sql >/dev/null 2>&1; $P -f supabase/schema.sql >/dev/null 2>&1; $P -f supabase/v7_providers.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do case "$f" in *20261221_*) ;; *) $P -f "$f" >/dev/null 2>&1;; esac; done
V=00000000-0000-0000-0000-00000000c1d1; ADMIN=00000000-0000-0000-0000-00000000c1d2
$P >/dev/null <<SQL
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ('$V', 'ids-visitor@test.local', now(), false), ('$ADMIN', 'ids-team@test.local', now(), false);
insert into public.admins (email) values ('ids-team@test.local') on conflict do nothing;
insert into public.support_messages (thread_user, sender, topic, body, created_at)
  select '$V', case when g % 3 = 0 then 'team' else 'visitor' end, 'trip', 'earlier message ' || g || ' · رسالة', now() - interval '30 days' + g * interval '1 minute' from generate_series(1, 650) g;
SQL
claims() { echo "{\"sub\":\"$1\",\"role\":\"authenticated\",\"email\":\"$2\",\"is_anonymous\":false}"; }
asv() { $P -c "set role authenticated" -c "select set_config('request.jwt.claims','$(claims $V ids-visitor@test.local)',false)" -c "$1" | tail -1; }
ast() { $P -c "set role authenticated" -c "select set_config('request.jwt.claims','$(claims $ADMIN ids-team@test.local)',false)" -c "$1" | tail -1; }
counts() { $P -c "select (select count(*) from public.support_messages where thread_user='$V') || '/' || (select count(*) from net.calls) || '/' || (select count(*) from public.audit_log where action like 'chat.%')"; }
A=aaaaaaaa-1111-4111-8111-00000000c1d1; B=bbbbbbbb-1111-4111-8111-00000000c1d2
apply() { $P -f "$UP" >/dev/null 2>&1 || echo "  (apply reported an error)"; }
apply
$P -c "insert into public.app_settings (key, value) values ('ntfy_topic', 'fixture-topic') on conflict (key) do update set value = excluded.value" >/dev/null
IDV=$(asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$A')")
IDT=$(ast "select public.team_reply('$V', 'Yes, until 21:00.', '$B')")
echo "committed (answers lost): visitor $IDV, team $IDT; rows/notifications/audit $(counts)"
C0=$(counts)
echo "== 1 supported rollback: older app only, schema kept"
expect "visitor status" "$(asv "select public.my_message_status('$A')")" "$IDV"
expect "team status" "$(ast "select public.team_reply_status('$V', '$B')")" "$IDT"
expect "visitor retry" "$(asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$A')")" "$IDV"
expect "team retry" "$(ast "select public.team_reply('$V', 'Yes, until 21:00.', '$B')")" "$IDT"
expect "older two-argument functions unchanged" "$(asv "select left(public.send_team_message('Older app message', 'general'), 3)")" "ok:"
C0=$(counts)
echo "== 2 removal without confirmation"
if $P -f "$DOWN" >/dev/null 2>&1; then bad "removal ran without confirmation (it is not an app rollback)"; else ok "removal refused without confirmation"; fi
echo "== 3 confirmed removal, then re-apply"
PGOPTIONS="-c yalla.chat_identity_removal=archive-and-remove" $P -f "$DOWN" >/dev/null 2>&1 || bad "confirmed removal failed"
expect "messages kept after removal" "$(counts | cut -d/ -f1)" "$(echo $C0 | cut -d/ -f1)"
apply
expect "visitor status after re-apply" "$(asv "select public.my_message_status('$A')")" "$IDV"
expect "team status after re-apply" "$(ast "select public.team_reply_status('$V', '$B')")" "$IDT"
expect "visitor retry after re-apply" "$(asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$A')")" "$IDV"
expect "team retry after re-apply" "$(ast "select public.team_reply('$V', 'Yes, until 21:00.', '$B')")" "$IDT"
expect "no new row, notification or audit entry" "$(counts)" "$C0"
expect "ledger state" "$($P -c "select state from public.chat_identity_state" 2>/dev/null)" "intact"
expect "migration recorded" "$($P -c "select count(*) from public.schema_migrations where version = '20261221_01_chat_client_ids'")" "1"
echo "== 4 references lost without the archive (manual drop), then re-apply"
$P -c "alter table public.support_messages drop column client_id cascade" -c "delete from public.chat_client_id_archive" >/dev/null 2>&1 || $P -c "alter table public.support_messages drop column client_id cascade" >/dev/null 2>&1
apply
expect "visitor status after an identity loss" "$(asv "select public.my_message_status('$A')")" "unknown"
expect "team status after an identity loss" "$(ast "select public.team_reply_status('$V', '$B')")" "unknown"
expect "ledger state" "$($P -c "select state from public.chat_identity_state" 2>/dev/null)" "lost"
expect "a fresh reference still works" "$(asv "select left(public.send_team_message('A new question', 'trip', 'cccccccc-1111-4111-8111-00000000c1d3'), 3)")" "ok:"
if [[ $FAILS -gt 0 ]]; then echo "CHAT ID ROLLBACK: $FAILS FAILED"; exit 1; fi
echo "ALL CHAT ID ROLLBACK TESTS PASSED"
