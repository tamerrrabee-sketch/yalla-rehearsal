-- Rollback of 20261220_01_sos_history_reconcile only (20261219_01 stays). Restores the 20261219_01 queue function and
-- state values. False times that the reconciliation removed are NOT restored. Unverifiable old times of 'unknown'
-- events go back to last_alert_at, so a later re-apply finds and preserves them again.
begin;

update public.sos_events set last_alert_at = coalesce(last_alert_at, unverified_alert_at) where alert_history = 'unknown';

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
  update public.sos_events set dispatch_state = outcome,
    last_alert_at = case when outcome = 'queued' then now() when p_level = 0 then null else last_alert_at end
    where id = p_event;
  insert into public.audit_log (actor_kind, action, entity, entity_id, detail)
    values ('system', case when p_level = 0 then 'sos.initial' else 'sos.escalate' end,
      'sos_events', p_event::text, jsonb_strip_nulls(jsonb_build_object('level', p_level,
      'dispatch_state', outcome, 'request_id', req_id)));
  return outcome = 'queued';
end $$;
revoke all on function public.queue_sos_notification(uuid, int) from public, anon, authenticated;

alter table public.sos_events drop constraint if exists sos_events_alert_history_check;
alter table public.sos_events drop column if exists alert_history;
alter table public.sos_events drop column if exists unverified_alert_at;
alter table public.sos_events drop column if exists last_queued_at;
delete from public.schema_migrations where version = '20261220_01_sos_history_reconcile';
commit;
