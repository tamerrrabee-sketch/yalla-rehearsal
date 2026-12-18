-- Install on staging before production. Notifications require an explicit SOS opt-in.
-- This replaces the legacy SOS trigger only. Other notify_team triggers are unchanged.
-- A pg_net request ID means queued after commit, not delivered or acknowledged.
begin;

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

create or replace function public.notify_sos_insert() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.status = 'new' and new.acknowledged_at is null and new.created_at > now() - interval '2 hours' then
    if public.queue_sos_notification(new.id, 0) then
      update public.sos_events set last_alert_at = now() where id = new.id;
    end if;
  end if;
  return new;
exception when others then
  -- An integration/audit failure must not block correct event storage.
  raise warning 'Yalla SOS: notification processing failed';
  return new;
end $$;
revoke all on function public.notify_sos_insert() from public, anon, authenticated;
-- Do not default a timestamp to "alert attempted" when no request has been queued.
alter table public.sos_events alter column last_alert_at drop default;
drop trigger if exists notify_team_sos_events on public.sos_events;
drop trigger if exists notify_sos_insert on public.sos_events;
create trigger notify_sos_insert after insert on public.sos_events
  for each row execute function public.notify_sos_insert();

create or replace function public.escalate_sos() returns int
language plpgsql security definer set search_path = pg_catalog as $$
declare e record; n int := 0; queued boolean;
begin
  if not exists (select 1 from public.app_settings where key = 'sos_notifications_enabled' and value = 'true') then
    return 0;
  end if;
  for e in
    select * from public.sos_events
    where acknowledged_at is null and status = 'new' and escalations < 3
      and created_at > now() - interval '2 hours'
      and now() - created_at >= (array[interval '3 minutes', interval '8 minutes', interval '15 minutes'])[escalations + 1]
    for update skip locked
  loop
    queued := public.queue_sos_notification(e.id, e.escalations + 1);
    -- Limits scheduled attempts even during an outage; not a count of delivered alerts.
    update public.sos_events set escalations = escalations + 1,
      last_alert_at = case when queued then now() else last_alert_at end where id = e.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.escalate_sos() from public, anon, authenticated;

insert into public.schema_migrations (version) values ('20261218_01_sos_dispatch_status') on conflict do nothing;
commit;
