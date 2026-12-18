-- Restore the legacy trigger and escalation behavior. Review dispatch and disable external
-- delivery in the destination before rolling back; old behavior does not honor the new opt-in.
begin;
drop trigger if exists notify_sos_insert on public.sos_events;
drop function if exists public.notify_sos_insert();
alter table public.sos_events alter column last_alert_at set default now();
do $$ begin
  if to_regprocedure('public.notify_team()') is not null and not exists (
    select 1 from pg_trigger where tgrelid='public.sos_events'::regclass and tgname='notify_team_sos_events'
  ) then
    create trigger notify_team_sos_events after insert on public.sos_events for each row execute function public.notify_team();
  end if;
end $$;

create or replace function public.escalate_sos() returns int language plpgsql security definer set search_path = public, extensions as $$
declare topic text; e record; n int := 0;
begin
  select value into topic from public.app_settings where key = 'ntfy_topic';
  for e in
    select * from public.sos_events
    where acknowledged_at is null and status = 'new' and escalations < 3
      and created_at > now() - interval '2 hours'
      and now() - created_at >= (array[interval '3 minutes', interval '8 minutes', interval '15 minutes'])[escalations + 1]
    for update skip locked
  loop
    if topic is not null and topic <> '' then
      begin
        perform net.http_post(url := 'https://ntfy.sh', body := jsonb_build_object('topic', topic,
          'title', 'Yalla · SOS NOT ACKNOWLEDGED (' || (e.escalations + 1) || '/3)',
          'message', 'A visitor pressed SOS ' || extract(minute from now() - e.created_at)::int || ' min ago and nobody has acknowledged it. Open the dashboard now.',
          'priority', 5, 'tags', jsonb_build_array('rotating_light', 'warning'),
          'click', 'https://tamerrrabee-sketch.github.io/yalla-app/admin.html'), headers := '{"Content-Type":"application/json"}'::jsonb);
      exception when others then null;
      end;
    end if;
    update public.sos_events set escalations = escalations + 1, last_alert_at = now() where id = e.id;
    insert into public.audit_log (actor_kind, action, entity, entity_id, detail)
      values ('system', 'sos.escalate', 'sos_events', e.id::text, jsonb_build_object('level', e.escalations + 1, 'alert_sent', topic is not null and topic <> ''));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.escalate_sos() from public, anon, authenticated;

drop function if exists public.queue_sos_notification(uuid,int);
delete from public.schema_migrations where version='20261218_01_sos_dispatch_status';
commit;
