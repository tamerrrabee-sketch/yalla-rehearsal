-- Sprint 4 (H8B fallback): newest-first, paginated chat history. LOCAL DRAFT - needs the owner's separate approval
-- for staging (see docs/CHAT_MIGRATION_RUNBOOK.md). Additive: the capped legacy lists (oldest 200 / 500 rows) are
-- unchanged for older app versions. Each page returns the newest rows first, below an optional message id, plus
-- has_more, so the newest messages of a long conversation are always reachable.
-- Rollback: supabase/rollbacks/20261221_02_chat_history_pages.down.sql (drops only these two functions).
begin;
create or replace function public.my_team_messages_page(p_before bigint default null, p_limit int default 100)
returns table (id bigint, sender text, topic text, body text, created_at timestamptz, read_at timestamptz, has_more boolean)
language plpgsql security definer set search_path = public as $$
declare lim int := greatest(1, least(coalesce(p_limit, 100), 200));
begin
  if auth.uid() is null then return; end if;
  if p_before is null then
    update public.support_messages m set read_at = now() where m.thread_user = auth.uid() and m.sender = 'team' and m.read_at is null;
  end if;
  return query
    with page as (select m.id, m.sender, m.topic, m.body, m.created_at, m.read_at from public.support_messages m
                  where m.thread_user = auth.uid() and (p_before is null or m.id < p_before) order by m.id desc limit lim + 1)
    select p.id, p.sender, p.topic, p.body, p.created_at, p.read_at, (select count(*) from page) > lim from page p order by p.id desc limit lim;
end $$;
revoke all on function public.my_team_messages_page(bigint, int) from public, anon;
grant execute on function public.my_team_messages_page(bigint, int) to authenticated;

create or replace function public.team_thread_page(p_user uuid, p_before bigint default null, p_limit int default 200)
returns table (id bigint, sender text, topic text, body text, team_member text, created_at timestamptz, has_more boolean)
language plpgsql security definer set search_path = public as $$
declare lim int := greatest(1, least(coalesce(p_limit, 200), 500));
begin
  if not public.is_admin() then return; end if;
  if p_before is null then
    update public.support_messages m set read_at = now() where m.thread_user = p_user and m.sender = 'visitor' and m.read_at is null;
  end if;
  return query
    with page as (select m.id, m.sender, m.topic, m.body, m.team_member, m.created_at from public.support_messages m
                  where m.thread_user = p_user and (p_before is null or m.id < p_before) order by m.id desc limit lim + 1)
    select p.id, p.sender, p.topic, p.body, p.team_member, p.created_at, (select count(*) from page) > lim from page p order by p.id desc limit lim;
end $$;
revoke all on function public.team_thread_page(uuid, bigint, int) from public, anon;
grant execute on function public.team_thread_page(uuid, bigint, int) to authenticated;
insert into public.schema_migrations (version) values ('20261221_02_chat_history_pages') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
