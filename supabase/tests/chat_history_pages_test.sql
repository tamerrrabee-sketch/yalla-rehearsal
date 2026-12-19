-- Sprint 4: paginated chat history returns the newest rows first and reaches every row; owner scoping; admin only.
\set ON_ERROR_STOP on
set client_min_messages = warning;
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values
  ('00000000-0000-0000-0000-000000000e91', 'pages-v@test.local', now(), false),
  ('00000000-0000-0000-0000-000000000e92', 'pages-o@test.local', now(), false),
  ('00000000-0000-0000-0000-000000000e93', 'pages-team@test.local', now(), false)
on conflict do nothing;
insert into public.admins (email) values ('pages-team@test.local') on conflict do nothing;
delete from public.support_messages where thread_user::text like '00000000-0000-0000-0000-000000000e9%';
insert into public.support_messages (thread_user, sender, topic, body, created_at)
  select '00000000-0000-0000-0000-000000000e91', case when g % 4 = 0 then 'team' else 'visitor' end, 'trip', 'm' || g, now() - interval '2 days' + g * interval '1 second' from generate_series(1, 650) g;
create temp table pg_claims as select id::text as uid, json_build_object('sub', id, 'role', 'authenticated', 'email', email, 'is_anonymous', false)::text as claims
  from auth.users where id::text like '00000000-0000-0000-0000-000000000e9%';
grant select on pg_claims to authenticated;
create or replace function pg_temp.as_user(p_uid text) returns void language sql as $$ select set_config('request.jwt.claims', (select claims from pg_claims where uid = p_uid), false) $$;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-000000000e91');
do $$ declare first_body text; more boolean; n int := 0; before bigint := null; got int; begin
  -- P1 the first page holds the newest message; the legacy list does not
  select body, has_more into first_body, more from public.my_team_messages_page() limit 1;
  assert first_body = 'm650' and more, 'P1 newest first';
  assert not exists (select 1 from public.my_team_messages() where body = 'm650'), 'P1 legacy list is capped at the oldest 200 (unchanged)';
  -- P2 paging reaches every row exactly once
  loop
    select count(*), min(id) into got, before from (select * from public.my_team_messages_page(before, 200)) x;
    n := n + got; exit when got < 200 or n > 2000;
  end loop;
  assert n = 650, 'P2 all 650 rows reachable, got ' || n;
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000e92');
do $$ begin
  assert (select count(*) from public.my_team_messages_page()) = 0, 'P3 another account sees nothing';
  assert (select count(*) from public.team_thread_page('00000000-0000-0000-0000-000000000e91')) = 0, 'P3 a visitor cannot read a thread';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-000000000e93');
do $$ declare b text; begin
  select body into b from public.team_thread_page('00000000-0000-0000-0000-000000000e91') limit 1;
  assert b = 'm650', 'P4 staff page newest first';
  assert (select count(*) from public.team_thread_page('00000000-0000-0000-0000-000000000e91', null, 9999)) = 500, 'P4 page size is capped at 500';
end $$;
reset role;
select 'ALL CHAT HISTORY PAGES TESTS PASSED';
