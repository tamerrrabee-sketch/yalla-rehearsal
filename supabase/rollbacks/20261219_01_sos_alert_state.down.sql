-- Rollback of 20261219_01_sos_alert_state: restores the 20261214_03 initial-status trigger and the 20261218_01 queue
-- function exactly, and drops dispatch_state. Note: restores the old behaviour that stamps last_alert_at on insert.
begin;
create or replace function public.force_initial_status() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then return new; end if;
  new.status := case tg_table_name when 'reports' then 'open' else 'new' end;
  if tg_table_name = 'reports' then new.resolved_at := null; end if;
  if tg_table_name = 'sos_events' then new.acknowledged_at := null; new.acknowledged_by := null; new.escalations := 0; new.last_alert_at := now(); end if;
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
  insert into public.audit_log (actor_kind, action, entity, entity_id, detail)
    values ('system', case when p_level = 0 then 'sos.initial' else 'sos.escalate' end,
      'sos_events', p_event::text, jsonb_strip_nulls(jsonb_build_object('level', p_level,
      'dispatch_state', outcome, 'request_id', req_id)));
  return outcome = 'queued';
end $$;
revoke all on function public.queue_sos_notification(uuid, int) from public, anon, authenticated;
alter table public.sos_events drop constraint if exists sos_events_dispatch_state_check;
alter table public.sos_events drop column if exists dispatch_state;
delete from public.schema_migrations where version = '20261219_01_sos_alert_state';
commit;
