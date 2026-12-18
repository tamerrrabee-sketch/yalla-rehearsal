-- Repair sprint H3: SOS recording vs queueing, for a visitor, a team admin and the database owner.
-- Local shim only (fake pg_net records calls in net.calls; nothing leaves the machine). Everything rolls back.
\set ON_ERROR_STOP on
set client_min_messages = warning;
begin;
do $$ begin if to_regclass('net.calls') is null then raise exception 'Requires the offline database shim'; end if; end $$;
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values
  ('00000000-0000-0000-0000-000000000f01', 'h3-visitor@test.local', now(), false),
  ('00000000-0000-0000-0000-000000000f02', 'h3-team@test.local', now(), false) on conflict do nothing;
insert into public.admins (email) values ('h3-team@test.local') on conflict do nothing;
create temp table h3_claims as select id::text as uid,
  json_build_object('sub', id, 'role', 'authenticated', 'email', email, 'is_anonymous', false)::text as claims
  from auth.users where id::text like '00000000-0000-0000-0000-000000000f0%';
grant select on h3_claims to authenticated;
create temp table h3_cases (who text, setting text, ev uuid, expect text);
grant all on h3_cases to authenticated;
create or replace function pg_temp.as_user(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', (select claims from h3_claims where uid = p_uid), false) $$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- fake transport for this test (rolled back): records the call, or fails when h3.fail = 1
create or replace function net.http_post(url text, body jsonb, headers jsonb default null) returns bigint language plpgsql as $f$
begin
  if current_setting('h3.fail', true) = '1' then raise exception 'fixture: transport down'; end if;
  insert into net.calls (url, body) values (url, body); return currval('net.calls_id_seq');
end $f$;
-- settings per scenario: disabled | not_configured (enabled, no topic) | queue_failed (enabled, transport raises) | queued
create or replace function pg_temp.setting(p text) returns void language plpgsql as $f$
begin
  delete from public.app_settings where key in ('sos_notifications_enabled', 'ntfy_topic');
  if p <> 'disabled' then insert into public.app_settings (key, value) values ('sos_notifications_enabled', 'true'); end if;
  if p in ('queue_failed', 'queued') then insert into public.app_settings (key, value) values ('ntfy_topic', 'h3-fake-topic'); end if;
  perform set_config('h3.fail', case when p = 'queue_failed' then '1' else '0' end, false);
end $f$;

insert into h3_cases select w, s, ('00000000-0000-0000-0000-0000000f1' || lpad((row_number() over ())::text, 3, '0'))::uuid, s
  from unnest(array['disabled', 'not_configured', 'queue_failed', 'queued']) s, unnest(array['visitor', 'admin', 'owner']) w;

-- run each insert with the right role; the visitor also tries to forge the alert fields
do $$ declare c record; begin
  for c in select * from h3_cases order by ev loop
    perform pg_temp.setting(c.setting);
    if c.who = 'owner' then
      insert into public.sos_events (id, user_id) values (c.ev, '00000000-0000-0000-0000-000000000f01');
    else
      perform pg_temp.as_user(case c.who when 'visitor' then '00000000-0000-0000-0000-000000000f01' else '00000000-0000-0000-0000-000000000f02' end);
      set local role authenticated;
      if c.who = 'visitor' then
        insert into public.sos_events (id, user_id, last_alert_at, dispatch_state) values (c.ev, auth.uid(), now() - interval '1 hour', 'queued');
      else
        insert into public.sos_events (id, user_id) values (c.ev, auth.uid());
      end if;
      reset role;
    end if;
  end loop;
end $$;

-- stored state == audit state; only queued events carry a queue timestamp; nothing is marked acknowledged
do $$ declare c record; e record; a text; n int := 0; begin
  for c in select * from h3_cases loop
    select * into e from public.sos_events where id = c.ev;
    select detail->>'dispatch_state' into a from public.audit_log where entity_id = c.ev::text and action = 'sos.initial';
    assert e.dispatch_state = c.expect, format('%s/%s stored %s', c.who, c.setting, e.dispatch_state);
    assert a = c.expect, format('%s/%s audit %s', c.who, c.setting, a);
    assert (e.last_alert_at is not null) = (c.expect = 'queued'), format('%s/%s last_alert_at %s', c.who, c.setting, e.last_alert_at);
    assert e.acknowledged_at is null and e.acknowledged_by is null, format('%s/%s acknowledged', c.who, c.setting);
    n := n + 1;
  end loop;
  assert n = 12, 'twelve cases';
  -- the fake transport was called only for the queued cases (3 roles), and no payload holds location or identity
  assert (select count(*) from net.calls where body->>'topic' = 'h3-fake-topic') = 3, 'three queued requests';
  assert not exists (select 1 from net.calls where body ?| array['lat','lng','user_id','booking_id']), 'no personal data in alert';
  assert not has_function_privilege('authenticated', 'public.queue_sos_notification(uuid,int)', 'EXECUTE');
end $$;

-- escalation: a disabled event is not escalated; a queued one keeps its timestamp moving only when queued again
do $$ begin
  perform pg_temp.setting('disabled');
  assert public.escalate_sos() = 0, 'disabled: no escalation';
end $$;
rollback;
select 'SOS ALERT STATE TESTS PASSED';
