-- Maintenance retest H3 (follow-up to 20261219_01; earlier files are not edited).
-- 20261219_01 fixed new events but left history wrong: events stored before it kept the time that the old trigger
-- stamped on every SOS (even when nothing was queued), and later attempts overwrote the state so a failed escalation
-- after a queued alert read as "nobody was notified". This migration reconciles every event against the audit log.
--
-- Policy (documented in docs/SOS_ALERT_HISTORY.md):
--   dispatch_state  = outcome of the LATEST recorded attempt (initial or escalation); 'not_attempted' when the event has
--                     no attempt records at all (then alert_history = 'unknown': it predates alert recording, or was
--                     created by the team directly, so whether an alert went out cannot be known).
--   last_queued_at  = time of the latest attempt that queued a request (audit record with dispatch_state 'queued').
--                     Earlier queue evidence is kept even if a later attempt failed. 'Queued' is not delivery.
--   last_alert_at   = same as last_queued_at (kept for older code): false times stamped without a queued attempt are
--                     removed; genuine queue times are kept.
--   alert_history   = 'known' | 'unknown'. For 'unknown' events nothing is invented: their old last_alert_at, which
--                     cannot be verified, moves to unverified_alert_at so it is never shown as a queued alert.
--   acknowledged_at / acknowledged_by / escalations are never changed.
-- Safe to run more than once (results are recomputed from the audit log). Rollback:
-- supabase/rollbacks/20261220_01_sos_history_reconcile.down.sql
begin;

alter table public.sos_events add column if not exists last_queued_at timestamptz;
alter table public.sos_events add column if not exists unverified_alert_at timestamptz;
alter table public.sos_events add column if not exists alert_history text not null default 'known';
alter table public.sos_events drop constraint if exists sos_events_alert_history_check;
alter table public.sos_events add constraint sos_events_alert_history_check check (alert_history in ('known', 'unknown'));

-- Same as 20261219_01, plus last_queued_at; a later failure never clears earlier queue evidence.
create or replace function public.queue_sos_notification(p_event uuid, p_level int) returns boolean
language plpgsql security definer set search_path = pg_catalog as $$
declare topic text; req_id bigint; outcome text := 'disabled';
begin
  if exists (select 1 from public.app_settings where key = 'sos_notifications_enabled' and value = 'true') then
    select nullif(btrim(value), '') into topic from public.app_settings where key = 'ntfy_topic';
    if topic is null then
      outcome := 'not_configured';
    else
      begin
        req_id := net.http_post(url := 'https://ntfy.sh', body := jsonb_build_object('topic', topic,
          'title', case when p_level = 0 then 'Yalla · New SOS event' else 'Yalla · Unacknowledged SOS event' end,
          'message', 'Open the Yalla team dashboard to review the event.', 'priority', 5),
          headers := '{"Content-Type":"application/json"}'::jsonb);
        outcome := case when req_id is null then 'queue_failed' else 'queued' end;
      exception when others then
        outcome := 'queue_failed';
      end;
    end if;
  end if;
  update public.sos_events set dispatch_state = outcome, alert_history = 'known',
    last_queued_at = case when outcome = 'queued' then now() else last_queued_at end,
    last_alert_at = case when outcome = 'queued' then now() when p_level = 0 then null else last_alert_at end
    where id = p_event;
  insert into public.audit_log (actor_kind, action, entity, entity_id, detail)
    values ('system', case when p_level = 0 then 'sos.initial' else 'sos.escalate' end,
      'sos_events', p_event::text, jsonb_strip_nulls(jsonb_build_object('level', p_level,
      'dispatch_state', outcome, 'request_id', req_id)));
  return outcome = 'queued';
end $$;
revoke all on function public.queue_sos_notification(uuid, int) from public, anon, authenticated;

-- Reconcile every stored event from its attempt records.
with att as (
  select a.entity_id, a.at, a.id, a.detail->>'dispatch_state' as st
  from public.audit_log a
  where a.entity = 'sos_events' and a.action in ('sos.initial', 'sos.escalate')
    and a.detail->>'dispatch_state' in ('disabled', 'not_configured', 'queue_failed', 'queued')
), ev as (
  select e.id,
    (select st from att where att.entity_id = e.id::text order by att.at desc, att.id desc limit 1) as latest,
    (select max(at) from att where att.entity_id = e.id::text and att.st = 'queued') as queued_at
  from public.sos_events e
)
update public.sos_events e set
  alert_history = case when ev.latest is null then 'unknown' else 'known' end,
  dispatch_state = coalesce(ev.latest, 'not_attempted'),
  last_queued_at = ev.queued_at,
  unverified_alert_at = case when ev.latest is null then coalesce(e.unverified_alert_at, e.last_alert_at) else null end,
  last_alert_at = ev.queued_at
from ev where ev.id = e.id;

insert into public.schema_migrations (version) values ('20261220_01_sos_history_reconcile') on conflict do nothing;
commit;
