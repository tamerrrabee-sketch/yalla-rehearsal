-- Tests for 20261214_02: SOS escalation timing and the error-log rate limit.
\set ON_ERROR_STOP on
begin;
set client_min_messages = warning;
insert into public.app_settings (key,value) values ('sos_notifications_enabled','true') on conflict (key) do update set value=excluded.value;
insert into public.app_settings (key, value) values ('ntfy_topic', 'test-topic-xyz') on conflict (key) do update set value = excluded.value;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000c1', 'sos@test.local', now()) on conflict do nothing;
delete from public.sos_events where user_id = '00000000-0000-0000-0000-0000000000c1';
insert into public.sos_events (id, user_id, created_at) values
  ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000c1', now() - interval '1 minute'),   -- too new
  ('00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-0000000000c1', now() - interval '4 minutes'),  -- due level 1
  ('00000000-0000-0000-0000-00000000c003', '00000000-0000-0000-0000-0000000000c1', now() - interval '20 minutes');-- due
insert into public.sos_events (id, user_id, created_at, acknowledged_at, status) values
  ('00000000-0000-0000-0000-00000000c004', '00000000-0000-0000-0000-0000000000c1', now() - interval '20 minutes', now(), 'contacted'); -- acknowledged
do $$ declare n int; begin
  n := public.escalate_sos();
  assert n = 2, 'E1 expected 2 escalations, got ' || n;
  n := public.escalate_sos();
  -- c003 is 20 min old: level 2 (8 min) is also due now; c002 (4 min) is not due for level 2
  assert n = 1, 'E2 expected 1 escalation, got ' || n;
  n := public.escalate_sos(); assert n = 1, 'E3 expected level 3 for c003, got ' || n;
  n := public.escalate_sos(); assert n = 0, 'E4 more than 3 escalations';
  assert (select escalations from public.sos_events where id = '00000000-0000-0000-0000-00000000c004') = 0, 'E5 acknowledged SOS escalated';
  assert (select escalations from public.sos_events where id = '00000000-0000-0000-0000-00000000c001') = 0, 'E6 new SOS escalated too early';
  assert (select count(*) from public.audit_log where action = 'sos.escalate') >= 4, 'E7 escalations not logged';
  raise notice 'escalation ok';
end $$;
-- rate limit: 70 inserts as anon, at most 60 stored in the minute
set role anon;
do $$ declare i int; begin
  for i in 1..70 loop insert into public.client_errors (msg) values ('flood ' || i); end loop;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.client_errors where created_at > now() - interval '1 minute') <= 60, 'R1 rate limit not applied';
  assert exists (select 1 from public.schema_migrations where version = '20261214_02_sos_escalation_ratelimit'), 'M1 migration not recorded';
  raise notice 'rate limit ok';
end $$;
-- C12: a visitor cannot file a complaint as 'refunded' or an SOS as 'closed'
grant usage on schema auth to authenticated;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","email":"sos@test.local"}', false);
insert into public.reports (case_no, type, status) values ('C12-TEST-' || extract(epoch from now())::bigint, 'r_other', 'refunded');
insert into public.sos_events (status, acknowledged_at) values ('closed', now());
reset role;
do $$ begin
  assert (select status from public.reports where case_no like 'C12-TEST-%' order by created_at desc limit 1) = 'open', 'S1 complaint status chosen by visitor';
  assert (select status = 'new' and acknowledged_at is null from public.sos_events where user_id = '00000000-0000-0000-0000-0000000000c1' order by created_at desc limit 1), 'S2 SOS status chosen by visitor';
  raise notice 'status on insert ok';
end $$;
rollback;
select 'ALL PHASE 1B TESTS PASSED' as result;
