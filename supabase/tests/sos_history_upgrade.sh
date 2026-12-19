#!/usr/bin/env bash
# Maintenance retest H3: SOS history on a POPULATED database upgraded from before the H3 fixes.
# Builds the database as it was before 20261219_01, stores real SOS history through the old functions (fake transport,
# nothing leaves the machine), then applies the fixes, applies again, rolls back only the newest and re-applies, and
# rolls back both and re-applies — checking every event against its audit records each time.
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres bash supabase/tests/sos_history_upgrade.sh
set -euo pipefail
case ${PGHOST:-localhost} in localhost|127.0.0.1|::1|/*) ;; *) echo 'Refusing a non-local PGHOST.' >&2; exit 2;; esac
cd "$(dirname "$0")/../.."
DB=yalla_sos_history; P="psql -X -q -v ON_ERROR_STOP=1 -U postgres -d $DB"
psql -X -q -U postgres -d postgres -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null
$P -f supabase/tests/supabase_shim.sql >/dev/null 2>&1; $P -f supabase/schema.sql >/dev/null 2>&1; $P -f supabase/v7_providers.sql >/dev/null 2>&1
for f in supabase/migrations/*.sql; do case "$f" in *20261219_01*|*20261220_01*) ;; *) $P -f "$f" >/dev/null 2>&1;; esac; done
$P >/dev/null <<'SQL'
-- fake transport: records the call, or fails when hist.fail = 1
create or replace function net.http_post(url text, body jsonb, headers jsonb default null) returns bigint language plpgsql as $f$
begin
  if current_setting('hist.fail', true) = '1' then raise exception 'fixture: transport down'; end if;
  insert into net.calls (url, body) values (url, body); return currval('net.calls_id_seq');
end $f$;
create or replace function public.hist_setting(p text) returns void language plpgsql as $f$
begin
  delete from public.app_settings where key in ('sos_notifications_enabled', 'ntfy_topic');
  perform set_config('hist.fail', case when p = 'queue_failed' then '1' else '0' end, false);
  if p <> 'disabled' then insert into public.app_settings (key, value) values ('sos_notifications_enabled', 'true'); end if;
  if p in ('queue_failed', 'queued') then insert into public.app_settings (key, value) values ('ntfy_topic', 'fixture-topic'); end if;
end $f$;
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ('00000000-0000-0000-0000-00000000e501', 'hist@test.local', now(), false);
create table public.hist_expect (name text primary key, ev uuid, state text, history text, queued boolean, ack boolean, unverified boolean);
SQL
# one visitor SOS per case, stored by the pre-fix code (force_initial_status of 20261214_03 stamps last_alert_at on every insert)
visitor_sos() { $P -Atc "select public.hist_setting('$2');" -c "set role authenticated;" \
  -c "select set_config('request.jwt.claims','{\"sub\":\"00000000-0000-0000-0000-00000000e501\",\"role\":\"authenticated\",\"email\":\"hist@test.local\",\"is_anonymous\":false}',false);" \
  -c "insert into public.sos_events (id, user_id) values ('$1', auth.uid());" >/dev/null; }
visitor_sos 00000000-0000-0000-0000-0000000e5a01 disabled
visitor_sos 00000000-0000-0000-0000-0000000e5a02 not_configured
visitor_sos 00000000-0000-0000-0000-0000000e5a03 queue_failed
visitor_sos 00000000-0000-0000-0000-0000000e5a04 queued
visitor_sos 00000000-0000-0000-0000-0000000e5a05 queued
visitor_sos 00000000-0000-0000-0000-0000000e5a06 queued
$P >/dev/null <<'SQL'
-- case 5: queued, then an escalation that failed (latest failed, earlier queue evidence must survive)
select public.hist_setting('queue_failed'); select public.queue_sos_notification('00000000-0000-0000-0000-0000000e5a05', 1);
-- case 6: queued, acknowledged by the team
update public.sos_events set acknowledged_at = now() - interval '1 minute', status = 'acknowledged' where id = '00000000-0000-0000-0000-0000000e5a06';
-- case 7: an event with no attempt records at all (team-created / predates alert recording), with an old time
set session_replication_role = replica;   -- no triggers: an event with no attempt records, as before alert recording
insert into public.sos_events (id, user_id, last_alert_at) values ('00000000-0000-0000-0000-0000000e5a07', '00000000-0000-0000-0000-00000000e501', now() - interval '3 days');
set session_replication_role = origin;
insert into public.hist_expect values
  ('disabled',          '00000000-0000-0000-0000-0000000e5a01', 'disabled',       'known',   false, false, false),
  ('not_configured',    '00000000-0000-0000-0000-0000000e5a02', 'not_configured', 'known',   false, false, false),
  ('queue_failed',      '00000000-0000-0000-0000-0000000e5a03', 'queue_failed',   'known',   false, false, false),
  ('queued',            '00000000-0000-0000-0000-0000000e5a04', 'queued',         'known',   true,  false, false),
  ('queued_then_failed','00000000-0000-0000-0000-0000000e5a05', 'queue_failed',   'known',   true,  false, false),
  ('queued_acked',      '00000000-0000-0000-0000-0000000e5a06', 'queued',         'known',   true,  true,  false),
  ('no_records',        '00000000-0000-0000-0000-0000000e5a07', 'not_attempted',  'unknown', false, false, true);
create table public.hist_before as select id, last_alert_at, acknowledged_at, escalations from public.sos_events;
SQL
echo "before the fix (as stored by the old code): events with an alert time / events whose records show a queued alert"
$P -Atc "select count(*) filter (where last_alert_at is not null) || ' / ' || (select count(distinct entity_id) from public.audit_log where detail->>'dispatch_state'='queued') from public.sos_events"
CALLS0=$($P -Atc "select count(*) from net.calls")
check() {   # every event against the documented policy and its audit records
$P -At <<SQL
do \$\$ declare r record; bad int := 0; qat timestamptz; begin
  for r in select x.*, e.dispatch_state ds, e.alert_history ah, e.last_alert_at la, e.last_queued_at lq, e.unverified_alert_at ua,
             e.acknowledged_at ak, e.escalations es, b.acknowledged_at bak, b.escalations bes, b.last_alert_at bla
           from public.hist_expect x join public.sos_events e on e.id = x.ev join public.hist_before b on b.id = x.ev loop
    select max(at) into qat from public.audit_log where entity_id = r.ev::text and detail->>'dispatch_state' = 'queued';
    if r.ds <> r.state then raise warning '% state % (want %)', r.name, r.ds, r.state; bad := bad + 1; end if;
    if r.ah <> r.history then raise warning '% history % (want %)', r.name, r.ah, r.history; bad := bad + 1; end if;
    if r.queued and (r.lq is distinct from qat or r.la is distinct from qat) then raise warning '% queue time not the recorded one', r.name; bad := bad + 1; end if;
    if not r.queued and (r.la is not null or r.lq is not null) then raise warning '% keeps an alert time with no queued attempt', r.name; bad := bad + 1; end if;
    if r.unverified and r.ua is distinct from r.bla then raise warning '% lost its unverifiable old time', r.name; bad := bad + 1; end if;
    if not r.unverified and r.ua is not null then raise warning '% has an invented unverified time', r.name; bad := bad + 1; end if;
    if r.ak is distinct from r.bak or r.es <> r.bes then raise warning '% acknowledgement/escalations changed', r.name; bad := bad + 1; end if;
  end loop;
  if (select count(*) from net.calls) <> $CALLS0 then raise warning 'the migration called the transport'; bad := bad + 1; end if;
  if bad > 0 then raise exception '$1: % problem(s)', bad; end if;
  raise notice '$1 ok';
end \$\$;
SQL
}
M19=supabase/migrations/20261219_01_sos_alert_state.sql; M20=supabase/migrations/20261220_01_sos_history_reconcile.sql
# ONLY_19=1 reproduces the 48b264e state (only 20261219_01), for fails-before evidence
if [[ -n ${ONLY_19:-} ]]; then $P -f $M19 >/dev/null 2>&1; echo "48b264e state (20261219_01 only): case | state | has alert time | queued attempt recorded | problem"
  $P -Atc "select x.name||' | '||e.dispatch_state||' | '||(e.last_alert_at is not null)||' | '||x.queued||' | '||case when (e.last_alert_at is not null)<>x.queued then 'FALSE ALERT TIME' when e.dispatch_state<>x.state and x.history='known' then 'LATEST ATTEMPT NOT SHOWN' else '' end from public.hist_expect x join public.sos_events e on e.id=x.ev order by x.name"; psql -X -q -U postgres -d postgres -c "drop database $DB"; exit 1; fi
R19=supabase/rollbacks/20261219_01_sos_alert_state.down.sql; R20=supabase/rollbacks/20261220_01_sos_history_reconcile.down.sql
$P -f $M19 >/dev/null 2>&1; $P -f $M20 >/dev/null 2>&1; check "first apply" 2>&1 | grep -E "ok|problem|WARNING"
$P -f $M19 >/dev/null 2>&1 || echo "re-apply 20261219_01 failed: problem"; $P -f $M20 >/dev/null 2>&1 || echo "re-apply 20261220_01 failed: problem"; check "apply again" 2>&1 | grep -E "ok|problem|WARNING"
$P -f $R20 >/dev/null 2>&1; $P -f $M20 >/dev/null 2>&1; check "roll back newest, re-apply" 2>&1 | grep -E "ok|problem|WARNING"
$P -f $R20 >/dev/null 2>&1; $P -f $R19 >/dev/null 2>&1; $P -f $M19 >/dev/null 2>&1; $P -f $M20 >/dev/null 2>&1; check "roll back both, re-apply" 2>&1 | grep -E "ok|problem|WARNING"
# after the fix: a later failed escalation keeps the earlier queue evidence, and a new queue sets a new time
$P -Atc "select public.hist_setting('queued');" -c "select public.queue_sos_notification('00000000-0000-0000-0000-0000000e5a01', 1);" -c "select public.hist_setting('not_configured');" -c "select public.queue_sos_notification('00000000-0000-0000-0000-0000000e5a01', 2);" >/dev/null
R=$($P -Atc "select case when dispatch_state='not_configured' and last_queued_at is not null and last_queued_at = last_alert_at then 'later failure keeps earlier queue evidence ok' else 'later failure lost queue evidence: problem' end from public.sos_events where id='00000000-0000-0000-0000-0000000e5a01'")
echo "$R"; [[ "$R" == *ok ]] || exit 1
psql -X -q -U postgres -d postgres -c "drop database $DB"
echo "ALL SOS HISTORY UPGRADE TESTS PASSED"
