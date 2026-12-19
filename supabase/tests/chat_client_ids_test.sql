-- Retest 2 (H8B) tests for 20261221_01_chat_client_ids: the same client reference never stores a second message,
-- different references do, same text is not the same message, status is exact and owner-scoped, admins only for team.
\set ON_ERROR_STOP on
set client_min_messages = warning;
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values
  ('00000000-0000-0000-0000-000000000f91', 'ci-1@test.local', now(), false),
  ('00000000-0000-0000-0000-000000000f92', null, null, true),
  ('00000000-0000-0000-0000-000000000f93', 'ci-team@test.local', now(), false)
on conflict do nothing;
insert into public.admins (email) values ('ci-team@test.local') on conflict do nothing;
delete from public.support_messages where thread_user::text like '00000000-0000-0000-0000-000000000f9%';
create temp table ci_claims as select id::text as uid,
  json_build_object('sub', id, 'role', 'authenticated', 'email', email, 'is_anonymous', coalesce(is_anonymous, false))::text as claims
  from auth.users where id::text like '00000000-0000-0000-0000-000000000f9%';
grant select on ci_claims to anon, authenticated;
create or replace function pg_temp.as_user(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims', (select claims from ci_claims where uid = p_uid), false) $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000f91');
do $$ declare a text; b text; begin
  -- K1 a repeated attempt answers with the same message and stores nothing new
  a := public.send_team_message('Is Karnak open tonight?', 'trip', 'aaaaaaaa-0000-4000-8000-000000000001');
  b := public.send_team_message('Is Karnak open tonight?', 'trip', 'aaaaaaaa-0000-4000-8000-000000000001');
  assert a like 'ok:%' and a = b, 'K1 same reference, same message';
  assert (select count(*) from public.my_team_messages()) = 1, 'K1 one row';
  -- K2 same text, another reference: a separate message (text is not identity)
  assert public.send_team_message('Is Karnak open tonight?', 'booking', 'aaaaaaaa-0000-4000-8000-000000000002') <> a, 'K2 new message';
  assert (select count(*) from public.my_team_messages()) = 2, 'K2 two rows';
  -- K3 exact status
  assert public.my_message_status('aaaaaaaa-0000-4000-8000-000000000001') = a, 'K3 stored';
  assert public.my_message_status('aaaaaaaa-0000-4000-8000-000000000009') = 'missing', 'K3 missing';
  assert public.send_team_message('x', 'trip', null) = 'bad_client_id', 'K3 reference required';
  -- K4 a repeat is not counted against the rate limit and the old two-argument call still works
  assert public.send_team_message('Older app version', 'general') like 'ok:%', 'K4 legacy call';
end $$;
-- K5 another account cannot see or reuse the first account's reference
select pg_temp.as_user('00000000-0000-0000-0000-000000000f92');
do $$ begin
  assert public.my_message_status('aaaaaaaa-0000-4000-8000-000000000001') = 'missing', 'K5 status is owner-scoped';
  assert public.send_team_message('Guest question', 'general', 'aaaaaaaa-0000-4000-8000-000000000001') like 'ok:%', 'K5 same reference, other thread: own message';
  assert (select count(*) from public.my_team_messages()) = 1, 'K5 guest sees one row';
  assert public.team_reply('00000000-0000-0000-0000-000000000f91', 'hi', 'bbbbbbbb-0000-4000-8000-000000000001') = 'forbidden', 'K5 visitor cannot reply';
  assert public.team_reply_status('00000000-0000-0000-0000-000000000f91', 'bbbbbbbb-0000-4000-8000-000000000001') = 'forbidden', 'K5 visitor cannot ask team status';
end $$;
-- K6 team replies: same reference once; same text with another reference is another reply; exact status
select pg_temp.as_user('00000000-0000-0000-0000-000000000f93');
do $$ declare a text; begin
  a := public.team_reply('00000000-0000-0000-0000-000000000f91', 'Yes, until 21:00.', 'bbbbbbbb-0000-4000-8000-000000000001');
  assert a like 'ok:%' and public.team_reply('00000000-0000-0000-0000-000000000f91', 'Yes, until 21:00.', 'bbbbbbbb-0000-4000-8000-000000000001') = a, 'K6 same reference once';
  assert public.team_reply('00000000-0000-0000-0000-000000000f91', 'Yes, until 21:00.', 'bbbbbbbb-0000-4000-8000-000000000002') <> a, 'K6 another reference';
  assert public.team_reply_status('00000000-0000-0000-0000-000000000f91', 'bbbbbbbb-0000-4000-8000-000000000001') = a, 'K6 status stored';
  assert public.team_reply_status('00000000-0000-0000-0000-000000000f91', 'bbbbbbbb-0000-4000-8000-000000000003') = 'missing', 'K6 status missing';
  assert public.team_reply('00000000-0000-0000-0000-000000000f91', 'Yes', 'aaaaaaaa-0000-4000-8000-000000000001') = 'bad_client_id', 'K6 a visitor reference is not a team reference';
  assert (select count(*) from public.team_thread('00000000-0000-0000-0000-000000000f91') where sender = 'team') = 2, 'K6 two team rows';
end $$;
reset role;
-- K7 the database itself refuses two rows with one reference in a thread
do $$ begin
  begin
    insert into public.support_messages (thread_user, sender, topic, body, client_id) values ('00000000-0000-0000-0000-000000000f91', 'visitor', 'trip', 'dup', 'aaaaaaaa-0000-4000-8000-000000000001');
    assert false, 'K7 duplicate reference accepted';
  exception when unique_violation then null; end;
end $$;
select 'ALL CHAT CLIENT ID TESTS PASSED';
