-- Repair sprint H3 (follow-up to 20261214_03 and 20261218_01; earlier files are not edited).
-- Problem: force_initial_status() (20261214_03) stamped last_alert_at := now() on every visitor SOS, so an event looked
-- "alerted" even when notifications were disabled, not configured or failed (audit: dispatch_state=disabled but
-- last_alert_at set). Fix:
--   * a visitor's new SOS starts with last_alert_at = null and dispatch_state = 'not_attempted';
--   * queue_sos_notification() records the outcome on the event itself (disabled | not_configured | queue_failed |
--     queued) and sets last_alert_at only when a request was queued. 'queued' means a pg_net request id exists: not
--     delivered, not read, not acknowledged. Acknowledgement stays acknowledged_at/acknowledged_by.
-- Safe to run more than once. Rollback: supabase/rollbacks/20261219_01_sos_alert_state.down.sql
begin;

alter table public.sos_events add column if not exists dispatch_state text not null default 'not_attempted';
alter table public.sos_events drop constraint if exists sos_events_dispatch_state_check;
alter table public.sos_events add constraint sos_events_dispatch_state_check
  check (dispatch_state in ('not_attempted', 'disabled', 'not_configured', 'queue_failed', 'queued'));

create or replace function public.force_initial_status() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then return new; end if;
  new.status := case tg_table_name when 'reports' then 'open' else 'new' end;
  if tg_table_name = 'reports' then new.resolved_at := null; end if;
  if tg_table_name = 'sos_events' then
    new.acknowledged_at := null; new.acknowledged_by := null; new.escalations := 0;
    new.last_alert_at := null; new.dispatch_state := 'not_attempted';
  end if;
  if tg_table_name in ('provider_applications') then new.notes := null; end if;
  return new;
end $$;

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

-- Events stored before this migration keep their history; mark the ones that never queued anything.
update public.sos_events e set dispatch_state = 'queued'
  where dispatch_state = 'not_attempted' and exists (select 1 from public.audit_log a
    where a.entity = 'sos_events' and a.entity_id = e.id::text and a.detail->>'dispatch_state' = 'queued');

insert into public.schema_migrations (version) values ('20261219_01_sos_alert_state') on conflict do nothing;
commit;
