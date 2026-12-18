-- Local shim only. No network. All fixture changes, including the fake notification requests, roll back.
\set ON_ERROR_STOP on
begin;
do $$ begin
  if to_regclass('net.calls') is null then raise exception 'Requires the offline database shim'; end if;
end $$;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000e01','sos-dispatch@test.local');
delete from public.app_settings where key = 'sos_notifications_enabled';
insert into public.app_settings (key,value) values ('ntfy_topic','test-fake-only') on conflict (key) do update set value=excluded.value;
insert into public.sos_events (id,user_id) values ('00000000-0000-0000-0000-000000000e02','00000000-0000-0000-0000-000000000e01');
do $$ begin
  assert (select detail->>'dispatch_state' = 'disabled' from public.audit_log where entity_id='00000000-0000-0000-0000-000000000e02' and action='sos.initial');
  assert (select last_alert_at is null from public.sos_events where id='00000000-0000-0000-0000-000000000e02');
  assert not exists (select 1 from net.calls where body->>'topic'='test-fake-only');
  assert not has_function_privilege('authenticated','public.queue_sos_notification(uuid,int)','EXECUTE');
  assert not has_function_privilege('anon','public.notify_sos_insert()','EXECUTE');
end $$;
insert into public.app_settings (key,value) values ('sos_notifications_enabled','true');
insert into public.sos_events (id,user_id,lat,lng,created_at) values
 ('00000000-0000-0000-0000-000000000e03','00000000-0000-0000-0000-000000000e01',10,20,now()-interval '4 minutes');
do $$ begin
  assert (select count(*) = 1 from net.calls where body->>'topic'='test-fake-only');
  assert (select detail->>'dispatch_state' = 'queued' and detail ? 'request_id' and not (detail ? 'alert_sent')
          from public.audit_log where entity_id='00000000-0000-0000-0000-000000000e03' and action='sos.initial');
  assert (select last_alert_at is not null from public.sos_events where id='00000000-0000-0000-0000-000000000e03');
  assert not exists (select 1 from net.calls where body->>'topic'='test-fake-only' and body ?| array['lat','lng','user_id','booking_id']);
  perform public.escalate_sos();
  assert (select detail->>'dispatch_state' = 'queued' from public.audit_log where entity_id='00000000-0000-0000-0000-000000000e03' and action='sos.escalate');
end $$;
create or replace function net.http_post(url text, body jsonb, headers jsonb default null) returns bigint language plpgsql as $$
begin raise exception 'fixture: queue failed'; end $$;
insert into public.sos_events (id,user_id) values ('00000000-0000-0000-0000-000000000e04','00000000-0000-0000-0000-000000000e01');
do $$ begin
  assert (select detail->>'dispatch_state' = 'queue_failed' and not (detail ? 'request_id')
          from public.audit_log where entity_id='00000000-0000-0000-0000-000000000e04' and action='sos.initial');
  assert (select last_alert_at is null from public.sos_events where id='00000000-0000-0000-0000-000000000e04');
end $$;
rollback;
select 'SOS DISPATCH TESTS PASSED';
