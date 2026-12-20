#!/usr/bin/env bash
# Sprints 4-6: chat message references across rollback/removal cycles on a POPULATED database (650 earlier rows).
# Each scenario starts from a fresh copy in which a visitor message and a team reply were committed with references
# whose answers were "lost". Statuses are checked for BOTH roles; whenever a status is "ok" the original reference is
# retried and must return the original row with no new row, audit entry or notification.
#   A  app-only rollback (schema kept)
#   B  confirmed removal -> re-apply (twice); a second removal before re-apply is refused
#   C  column dropped by hand, ledger kept -> re-apply restores from the ledger, verified
#   D  ledger lost with the column -> 'lost' and 'unknown' for both, sticky across re-apply and a refused removal;
#      recovery refuses until the original mappings are restored from a backup, then recovers
#   E  one mapping missing after a confirmed removal -> 'lost' (affected 'unknown', other 'ok'), sticky; recovery
#      after restoring that mapping
#   F  one mapping missing while the column is live -> removal records 'lost' and refuses; recovery from the live column
#   G  removal repeated before re-apply with a mapping missing -> second removal refused; re-apply -> 'lost'
#   H  a failure late in re-apply rolls the whole re-apply back; re-apply after fixing it succeeds
#   I  (sprint 6) visitor mapping missing, loss detected while the column is live, THEN the column is lost and the
#      migration re-applied: column loss recorded, recovery refuses (no rebaseline from the recreated column), the
#      original-reference retry stores nothing; after restoring the mapping, recovery gives back the original rows
#   J  the same with the team mapping missing
#   K  direct reference-bearing calls while lost: unmatched (old or new) references store nothing and notify nobody
#      ('unknown'); an exact stored match still answers with its original row
#   L  column dropped and re-created by hand (no migration) while lost: recovery does not trust the new column
#   M  (sprint 7) same original column: a mapping AND its live value lost -> recovery refuses (the baseline is not
#      reproduced), statuses 'unknown', retries store/notify/audit nothing; restoring the mapping recovers the original row
#   N  original mapping restored but the live row carries a conflicting non-null id -> recovery refuses; after the live
#      value is corrected, recovery gives back the original row
#   (M and N for both the visitor and the team reference)
# The older two-argument functions are checked to work after every scenario.
# Fail-before: OLD_REF=<commit> runs the same steps with that commit's migration and removal script.
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres bash supabase/tests/chat_identity_rollback.sh
set -uo pipefail
case ${PGHOST:-localhost} in localhost|127.0.0.1|::1|/*) ;; *) echo 'Refusing a non-local PGHOST.' >&2; exit 2;; esac
cd "$(dirname "$0")/../.."
DB=yalla_chat_ids; TPL=yalla_chat_ids_tpl; P="psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d $DB"
UP=supabase/migrations/20261221_01_chat_client_ids.sql; DOWN=supabase/rollbacks/20261221_01_chat_client_ids.down.sql
if [[ -n ${OLD_REF:-} ]]; then T=$(mktemp -d); git show "$OLD_REF:$UP" > $T/up.sql; git show "$OLD_REF:$DOWN" > $T/down.sql; UP=$T/up.sql; DOWN=$T/down.sql; echo "(fail-before mode: $OLD_REF)"; fi
FAILS=0; ok() { echo "  ok   $1"; }; bad() { echo "  FAIL $1"; FAILS=$((FAILS+1)); }
expect() { [[ "$2" == "$3" ]] && ok "$1 ($2)" || bad "$1: got '$2', want '$3'"; }
V=00000000-0000-0000-0000-00000000c1d1; ADMIN=00000000-0000-0000-0000-00000000c1d2
A=aaaaaaaa-1111-4111-8111-00000000c1d1; B=bbbbbbbb-1111-4111-8111-00000000c1d2
claims() { echo "{\"sub\":\"$1\",\"role\":\"authenticated\",\"email\":\"$2\",\"is_anonymous\":false}"; }
asv() { $P -c "set role authenticated" -c "select set_config('request.jwt.claims','$(claims $V ids-visitor@test.local)',false)" -c "$1" 2>/dev/null | tail -1; }
ast() { $P -c "set role authenticated" -c "select set_config('request.jwt.claims','$(claims $ADMIN ids-team@test.local)',false)" -c "$1" 2>/dev/null | tail -1; }
counts() { $P -c "select (select count(*) from public.support_messages where thread_user='$V') || '/' || (select count(*) from net.calls) || '/' || (select count(*) from public.audit_log where action like 'chat.%')"; }
apply() { $P -f "$UP" >/dev/null 2>&1; }
remove() { PGOPTIONS="-c yalla.chat_identity_removal=archive-and-remove" $P -f "$DOWN" >/dev/null 2>&1; }
state() { $P -c "select state from public.chat_identity_state" 2>/dev/null; }
vstat() { asv "select public.my_message_status('$A')"; }
tstat() { ast "select public.team_reply_status('$V', '$B')"; }

# template: populated, migrated, two committed attempts
psql -X -q -U postgres -d postgres -c "drop database if exists $TPL" -c "create database $TPL" >/dev/null 2>&1
TP="psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d $TPL"
$TP -f supabase/tests/supabase_shim.sql >/dev/null 2>&1; $TP -f supabase/schema.sql >/dev/null 2>&1; $TP -f supabase/v7_providers.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do case "$f" in *20261221_*) ;; *) $TP -f "$f" >/dev/null 2>&1;; esac; done
$TP >/dev/null <<SQL
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ('$V', 'ids-visitor@test.local', now(), false), ('$ADMIN', 'ids-team@test.local', now(), false);
insert into public.admins (email) values ('ids-team@test.local') on conflict do nothing;
insert into public.support_messages (thread_user, sender, topic, body, created_at)
  select '$V', case when g % 3 = 0 then 'team' else 'visitor' end, 'trip', 'earlier message ' || g || ' · رسالة', now() - interval '30 days' + g * interval '1 minute' from generate_series(1, 650) g;
insert into public.app_settings (key, value) values ('ntfy_topic', 'fixture-topic') on conflict (key) do update set value = excluded.value;
SQL
P0=$P; P="$TP"; apply
IDV=$(asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$A')")
IDT=$(ast "select public.team_reply('$V', 'Yes, until 21:00.', '$B')")
P=$P0
echo "template: 650 earlier rows; committed with lost answers: visitor $IDV, team $IDT"
fresh() { echo "== $1"; psql -X -q -U postgres -d postgres -c "drop database if exists $DB" -c "create database $DB template $TPL" >/dev/null 2>&1; C0=$(counts); }
retries_ok() {   # only when a status is ok: the original reference returns the original row, nothing new anywhere
  [[ "$(vstat)" == "$IDV" ]] && expect "$1 visitor retry" "$(asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$A')")" "$IDV"
  [[ "$(tstat)" == "$IDT" ]] && expect "$1 team retry" "$(ast "select public.team_reply('$V', 'Yes, until 21:00.', '$B')")" "$IDT"
  expect "$1 no new row, notification or audit entry" "$(counts)" "$C0"; }
legacy_ok() { expect "$1 older two-argument visitor send" "$(asv "select left(public.send_team_message('Older app message', 'general'), 3)")" "ok:"
  expect "$1 older two-argument team reply" "$(ast "select left(public.team_reply('$V', 'Older app reply'), 3)")" "ok:"; }

fresh "A app-only rollback (schema kept)"
expect "A visitor status" "$(vstat)" "$IDV"; expect "A team status" "$(tstat)" "$IDT"; retries_ok A
if $P -f "$DOWN" >/dev/null 2>&1; then bad "A removal ran without confirmation"; else ok "A removal refused without confirmation"; fi
expect "A still intact" "$(state)" "intact"; legacy_ok A

fresh "B confirmed removal, then re-apply (twice)"
remove || bad "B confirmed removal failed"
if remove; then bad "B a second removal before re-apply ran"; else ok "B second removal before re-apply refused"; fi
apply; apply
expect "B state" "$(state)" "intact"; expect "B visitor status" "$(vstat)" "$IDV"; expect "B team status" "$(tstat)" "$IDT"; retries_ok B; legacy_ok B

fresh "C column dropped by hand, ledger kept"
$P -c "alter table public.support_messages drop column client_id cascade" >/dev/null 2>&1
apply
expect "C state" "$(state)" "intact"; expect "C visitor status" "$(vstat)" "$IDV"; expect "C team status" "$(tstat)" "$IDT"; retries_ok C

fresh "D ledger lost with the column"
$P -c "create table public.ledger_backup as select * from public.chat_client_id_archive" >/dev/null 2>&1
$P -c "alter table public.support_messages drop column client_id cascade" -c "delete from public.chat_client_id_archive" >/dev/null 2>&1
apply; expect "D state" "$(state)" "lost"; expect "D visitor status" "$(vstat)" "unknown"; expect "D team status" "$(tstat)" "unknown"
apply; expect "D still lost after another re-apply" "$(state)" "lost"
if remove; then bad "D removal ran while lost"; else ok "D removal refused while lost"; fi
apply; expect "D visitor status after removal attempt + re-apply" "$(vstat)" "unknown"; expect "D team status" "$(tstat)" "unknown"; expect "D state" "$(state)" "lost"
expect "D recovery refuses without the mappings" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
expect "D nothing new while lost" "$(counts)" "$C0"
$P -c "insert into public.chat_client_id_archive select * from public.ledger_backup on conflict do nothing" >/dev/null 2>&1
expect "D recovery after restoring the mappings from a backup" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
expect "D state" "$(state)" "intact"; expect "D visitor status" "$(vstat)" "$IDV"; expect "D team status" "$(tstat)" "$IDT"; retries_ok D

fresh "E one mapping missing after a confirmed removal"
remove || bad "E removal failed"
$P -c "create table public.one_backup as select * from public.chat_client_id_archive where client_id = '$A'" -c "delete from public.chat_client_id_archive where client_id = '$A'" >/dev/null 2>&1
apply; apply
expect "E state" "$(state)" "lost"; expect "E affected visitor status" "$(vstat)" "unknown"; expect "E intact team status" "$(tstat)" "$IDT"
if remove; then bad "E removal ran while lost"; else ok "E removal refused while lost"; fi
apply; expect "E still lost" "$(state)" "lost"; expect "E visitor still unknown" "$(vstat)" "unknown"
expect "E recovery refuses while the mapping is missing" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
$P -c "insert into public.chat_client_id_archive select * from public.one_backup" >/dev/null 2>&1
expect "E recovery after restoring the mapping" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
expect "E visitor status" "$(vstat)" "$IDV"; retries_ok E

fresh "F one mapping missing while the column is live"
$P -c "delete from public.chat_client_id_archive where client_id = '$A'" >/dev/null 2>&1
if remove; then bad "F removal ran with a mismatched ledger"; else ok "F removal refused"; fi
expect "F state recorded" "$(state)" "lost"
expect "F column kept: visitor status" "$(vstat)" "$IDV"; expect "F team status" "$(tstat)" "$IDT"
expect "F recovery from the live column" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
remove || bad "F removal after recovery failed"; apply
expect "F state" "$(state)" "intact"; expect "F visitor status" "$(vstat)" "$IDV"; retries_ok F

fresh "G removal repeated before re-apply, with a mapping missing"
remove || bad "G removal failed"
$P -c "delete from public.chat_client_id_archive where client_id = '$A'" >/dev/null 2>&1
if remove; then bad "G second removal ran"; else ok "G second removal refused"; fi
apply
expect "G state" "$(state)" "lost"; expect "G affected visitor status" "$(vstat)" "unknown"; expect "G team status" "$(tstat)" "$IDT"
expect "G nothing new" "$(counts)" "$C0"

fresh "H a failure late in re-apply"
remove || bad "H removal failed"
$P -c "alter table public.schema_migrations add constraint h_block check (version <> '20261221_01_chat_client_ids')" >/dev/null 2>&1
if apply; then bad "H re-apply should have failed"; else ok "H re-apply failed"; fi
expect "H all-or-nothing: column absent" "$($P -c "select count(*) from information_schema.columns where table_name='support_messages' and column_name='client_id'")" "0"
expect "H all-or-nothing: state unchanged" "$(state)" "removed"
$P -c "alter table public.schema_migrations drop constraint h_block" >/dev/null 2>&1
apply; expect "H state" "$(state)" "intact"; expect "H visitor status" "$(vstat)" "$IDV"; expect "H team status" "$(tstat)" "$IDT"; retries_ok H; legacy_ok H

colost() { $P -c "select col_lost from public.chat_identity_state" 2>/dev/null; }
baseline() { $P -c "select n || '/' || agg from public.chat_identity_state" 2>/dev/null; }
vsend() { asv "select public.send_team_message('Is Karnak open tonight?', 'trip', '$1')"; }
tsend() { ast "select public.team_reply('$V', 'Yes, until 21:00.', '$1')"; }
later_loss() {   # $1 label, $2 missing reference, $3 role of the missing reference (v|t)
  fresh "$1 $3 mapping missing, loss seen with a live column, then the column is lost"
  local B0; B0=$(baseline)
  $P -c "create table public.lm_backup as select * from public.chat_client_id_archive where client_id = '$2'" -c "delete from public.chat_client_id_archive where client_id = '$2'" >/dev/null 2>&1
  if remove; then bad "$1 removal ran with a mismatched ledger"; else ok "$1 removal refused"; fi
  expect "$1 loss recorded with the column live" "$(state)/$(colost)" "lost/f"
  $P -c "alter table public.support_messages drop column client_id cascade" >/dev/null 2>&1
  apply
  expect "$1 still lost; the column loss is recorded" "$(state)/$(colost)" "lost/t"
  if [[ $3 == v ]]; then expect "$1 affected visitor status" "$(vstat)" "unknown"; expect "$1 other (team) status" "$(tstat)" "$IDT"
  else expect "$1 affected team status" "$(tstat)" "unknown"; expect "$1 other (visitor) status" "$(vstat)" "$IDV"; fi
  expect "$1 recovery refuses (no rebaseline from the recreated column)" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
  expect "$1 original baseline unchanged" "$(baseline)" "$B0"
  if [[ $3 == v ]]; then expect "$1 visitor original-reference retry stores nothing" "$(vsend $A)" "unknown"; expect "$1 exact team match still answers" "$(tsend $B)" "$IDT"
  else expect "$1 team original-reference retry stores nothing" "$(tsend $B)" "unknown"; expect "$1 exact visitor match still answers" "$(vsend $A)" "$IDV"; fi
  expect "$1 nothing new while unknown (rows/notifications/audit)" "$(counts)" "$C0"
  $P -c "insert into public.chat_client_id_archive select * from public.lm_backup" >/dev/null 2>&1
  expect "$1 recovery after restoring the mapping from a backup" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
  expect "$1 state" "$(state)/$(colost)" "intact/f"; expect "$1 visitor status: original row" "$(vstat)" "$IDV"; expect "$1 team status: original row" "$(tstat)" "$IDT"
  retries_ok "$1"; legacy_ok "$1"; }
later_loss I "$A" v
later_loss J "$B" t

fresh "K direct reference-bearing calls while lost"
$P -c "alter table public.support_messages drop column client_id cascade" -c "delete from public.chat_client_id_archive" >/dev/null 2>&1
apply; expect "K state" "$(state)" "lost"
expect "K visitor original reference" "$(vsend $A)" "unknown"; expect "K team original reference" "$(tsend $B)" "unknown"
expect "K visitor new reference" "$(vsend cccccccc-1111-4111-8111-00000000c1d3)" "unknown"; expect "K team new reference" "$(tsend dddddddd-1111-4111-8111-00000000c1d4)" "unknown"
expect "K statuses stay unknown" "$(vstat)/$(tstat)" "unknown/unknown"
expect "K nothing stored, notified or audited" "$(counts)" "$C0"
legacy_ok K

fresh "L column dropped and re-created by hand while lost"
$P -c "delete from public.chat_client_id_archive where client_id = '$A'" >/dev/null 2>&1
remove; expect "L lost with the column live" "$(state)/$(colost)" "lost/f"
$P -c "alter table public.support_messages drop column client_id cascade" -c "alter table public.support_messages add column client_id uuid" \
   -c "update public.support_messages m set client_id = a.client_id from public.chat_client_id_archive a where m.id = a.message_id" >/dev/null 2>&1
expect "L recovery does not trust a re-created column" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
expect "L visitor stays unknown" "$(vstat)" "unknown"; expect "L nothing new" "$(counts)" "$C0"

lost_checks() {   # $1 label, $2 role (v|t), $3 baseline before: refusal leaves everything unresolved and side-effect free
  expect "$1 state stays lost" "$(state)" "lost"
  expect "$1 original baseline unchanged" "$(baseline)" "$3"
  if [[ $2 == v ]]; then expect "$1 affected visitor status" "$(vstat)" "unknown"; expect "$1 visitor original-reference retry stores nothing" "$(vsend $A)" "unknown"
  else expect "$1 affected team status" "$(tstat)" "unknown"; expect "$1 team original-reference retry stores nothing" "$(tsend $B)" "unknown"; fi
  expect "$1 new reference stores nothing either" "$(vsend eeeeeeee-1111-4111-8111-00000000c1d5)/$(tsend ffffffff-1111-4111-8111-00000000c1d6)" "unknown/unknown"
  expect "$1 no message, audit entry or notification attempt" "$(counts)" "$C0"; }
same_column_loss() {   # $1 label, $2 reference, $3 role
  fresh "$1 $3: mapping and live value lost on the same original column"
  local B0; B0=$(baseline)
  $P -c "create table public.sc_backup as select * from public.chat_client_id_archive where client_id = '$2'" -c "delete from public.chat_client_id_archive where client_id = '$2'" >/dev/null 2>&1
  if remove; then bad "$1 removal ran"; else ok "$1 removal refused and recorded the loss"; fi
  $P -c "update public.support_messages set client_id = null where client_id = '$2'" >/dev/null 2>&1
  expect "$1 column number unchanged" "$($P -c "select col_attnum = public.chat_col_attnum() from public.chat_identity_state")" "t"
  expect "$1 recovery refuses (the original baseline is not reproduced)" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
  lost_checks "$1" "$3" "$B0"
  $P -c "insert into public.chat_client_id_archive select * from public.sc_backup" >/dev/null 2>&1
  expect "$1 recovery after restoring the mapping from a backup" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
  expect "$1 state" "$(state)" "intact"; expect "$1 visitor status: original row" "$(vstat)" "$IDV"; expect "$1 team status: original row" "$(tstat)" "$IDT"
  retries_ok "$1"; legacy_ok "$1"; }
conflicting_restore() {   # $1 label, $2 reference, $3 role
  fresh "$1 $3: original mapping restored, live row carries a conflicting id"
  local B0; B0=$(baseline)
  $P -c "create table public.cf_backup as select * from public.chat_client_id_archive where client_id = '$2'" -c "delete from public.chat_client_id_archive where client_id = '$2'" >/dev/null 2>&1
  remove; $P -c "alter table public.support_messages drop column client_id cascade" >/dev/null 2>&1; apply
  expect "$1 lost with the column loss recorded" "$(state)/$(colost)" "lost/t"
  $P -c "insert into public.chat_client_id_archive select * from public.cf_backup" \
     -c "update public.support_messages set client_id = '99999999-1111-4111-8111-00000000c1d9' where id = (select message_id from public.cf_backup)" >/dev/null 2>&1
  expect "$1 the archive matches the original baseline again" "$($P -c "select (select n || '/' || agg from public.chat_ledger_now()) = (select n || '/' || agg from public.chat_identity_state)")" "t"
  expect "$1 recovery refuses the conflicting live id" "$($P -c "select left(public.chat_identity_recover(), 10)" 2>/dev/null)" "still lost"
  lost_checks "$1" "$3" "$B0"
  $P -c "update public.support_messages set client_id = null where id = (select message_id from public.cf_backup)" >/dev/null 2>&1
  expect "$1 recovery after the live value is corrected" "$($P -c "select left(public.chat_identity_recover(), 9)" 2>/dev/null)" "recovered"
  expect "$1 state" "$(state)" "intact"; expect "$1 visitor status: original row" "$(vstat)" "$IDV"; expect "$1 team status: original row" "$(tstat)" "$IDT"
  retries_ok "$1"; legacy_ok "$1"; }
same_column_loss M "$A" v
same_column_loss M2 "$B" t
conflicting_restore N "$A" v
conflicting_restore N2 "$B" t

psql -X -q -U postgres -d postgres -c "drop database if exists $DB" -c "drop database if exists $TPL" >/dev/null 2>&1
if [[ $FAILS -gt 0 ]]; then echo "CHAT ID ROLLBACK: $FAILS FAILED"; exit 1; fi
echo "ALL CHAT ID ROLLBACK TESTS PASSED"
