-- Retest 2 (H8B): a stable per-message client reference for team chat, enforced by the server.
-- LOCAL DRAFT - needs the owner's separate approval before it is applied to staging, and is not to be applied to
-- production as part of this repair. The app works with or without it: without it, an unconfirmed send is never
-- resolved automatically (the person decides after looking at the conversation).
--
-- What it adds (nothing existing changes, so it is safe to run more than once and easy to roll back):
--   support_messages.client_id uuid, unique per thread when present
--   send_team_message(p_body, p_topic, p_client_id)  visitor send; repeating the same p_client_id stores nothing new;
--                                                    'unknown' (nothing stored) while the references are not intact
--   team_reply(p_user, p_body, p_client_id)           team reply; same rules
--   my_message_status(p_client_id)                    'ok:<id>' if this visitor's message with that reference exists, else 'missing'
--   team_reply_status(p_user, p_client_id)            the same for a team reply in a thread (admins only)
-- The two-argument functions stay as they are for older app versions.
-- IDENTITY LEDGER (sprint 5). Every reference is recorded the moment its message is stored (trigger), in
-- chat_client_id_archive, and folded into an order-independent baseline (row count + sum of per-row hashes over
-- message id, thread, sender and client id) kept in chat_identity_state. Nothing but those triggers moves the baseline:
-- removal and re-apply never rewrite it, so a later cycle can never turn a known loss into "intact".
--   * The supported rollback is the APP ONLY: the schema is additive and the two-argument functions are unchanged.
--   * supabase/rollbacks/20261221_01_chat_client_ids.down.sql is not an app rollback: it first verifies the ledger
--     (and records 'lost' if it does not match), then refuses unless the ledger is intact, the column is still there
--     and removal is explicitly confirmed. It never re-baselines.
--   * Re-applying restores references from the ledger and verifies every surviving mapping and the baseline. Any
--     mismatch, a missing ledger, or an earlier 'lost' keeps the state 'lost' (sticky); the status functions then answer
--     'unknown' (never 'missing') for references they cannot find, so no client resends an attempt whose identity is
--     unknown. Only public.chat_identity_recover() (database owner only, run by hand) can clear 'lost', and only by
--     verification against the ORIGINAL baseline (sprint 7): the archive, plus live references of the very column the
--     ledger was verified against (same attnum, never recorded lost), must reproduce the baseline exactly, with no
--     conflicting or unexplained live values in either direction (e.g. missing mappings restored from a backup). A column found absent at any re-apply, also
--     one made while already 'lost', is recorded as lost (sprint 6).
--   * Sprint 6: while not intact, the reference-bearing writes store nothing for an unmatched reference and answer
--     'unknown' (an exact stored match still answers 'ok:<id>'), so no client or direct call can duplicate a message
--     whose link was lost. The two-argument functions are unchanged for older app versions.
-- Staging plan: docs/CHAT_MIGRATION_RUNBOOK.md (one transaction, locks, optional prebuilt index, ledger checks,
-- PostgREST discovery of the old and new functions).
begin;
set local lock_timeout = '5s';        -- never queue behind long transactions while holding up chat traffic
set local statement_timeout = '120s';

create table if not exists public.chat_client_id_archive (
  message_id bigint primary key, thread_user uuid not null, sender text not null, client_id uuid not null,
  archived_at timestamptz not null default now());
create table if not exists public.chat_identity_state (
  id int primary key default 1 check (id = 1),
  state text not null check (state in ('intact', 'removed', 'lost')),
  at timestamptz not null default now());
alter table public.chat_identity_state add column if not exists n bigint;            -- baseline: number of references
alter table public.chat_identity_state add column if not exists agg bigint;          -- baseline: sum of row hashes mod 2^62
alter table public.chat_identity_state add column if not exists col_lost boolean not null default false;   -- lost while the column was gone
alter table public.chat_identity_state add column if not exists note text;
alter table public.chat_identity_state add column if not exists col_attnum smallint;   -- sprint 6: the exact column the ledger was verified against
alter table public.chat_client_id_archive enable row level security;
alter table public.chat_identity_state enable row level security;
revoke all on public.chat_client_id_archive, public.chat_identity_state from public, anon, authenticated;

create or replace function public.chat_id_hash(p_id bigint, p_thread uuid, p_sender text, p_cid uuid) returns bigint
language sql immutable as $$ select ('x' || substr(md5(p_id || '|' || p_thread || '|' || p_sender || '|' || p_cid), 1, 15))::bit(60)::bigint $$;
-- the ledger as it is now: count and hash sum, plus mismatches against the messages that still exist
create or replace function public.chat_ledger_now(out n bigint, out agg bigint, out bad bigint) language sql stable security definer set search_path = public as $$
  select (select count(*) from public.chat_client_id_archive),
         (select coalesce(sum(public.chat_id_hash(message_id, thread_user, sender, client_id)), 0) % 4611686018427387904 from public.chat_client_id_archive)::bigint,
         (select count(*) from public.chat_client_id_archive a join public.support_messages m on m.id = a.message_id
           where m.thread_user <> a.thread_user or m.sender <> a.sender) $$;   -- mappings whose message exists but does not match
revoke all on function public.chat_ledger_now() from public, anon, authenticated;
-- Sprint 6: identity of the live client_id column. A dropped and re-created column gets a new attnum, so a recreated
-- (and therefore incomplete) column can never pass for the column the ledger was verified against.
create or replace function public.chat_col_attnum() returns smallint language sql stable security definer set search_path = public as $$
  select attnum from pg_attribute where attrelid = 'public.support_messages'::regclass and attname = 'client_id' and not attisdropped $$;
revoke all on function public.chat_col_attnum() from public, anon, authenticated;

-- Keeps the ledger in step with the messages. Uses to_jsonb so it never fails if the column is absent.
create or replace function public.chat_ids_track_ins() returns trigger language plpgsql security definer set search_path = public as $$
declare c uuid := (to_jsonb(new) ->> 'client_id')::uuid;
begin
  if c is not null then
    insert into public.chat_client_id_archive (message_id, thread_user, sender, client_id) values (new.id, new.thread_user, new.sender, c) on conflict (message_id) do nothing;
    if found then update public.chat_identity_state set n = coalesce(n, 0) + 1, agg = (coalesce(agg, 0) + public.chat_id_hash(new.id, new.thread_user, new.sender, c)) % 4611686018427387904 where id = 1; end if;
  end if;
  return new;
end $$;
create or replace function public.chat_ids_track_del() returns trigger language plpgsql security definer set search_path = public as $$
declare a record;
begin
  delete from public.chat_client_id_archive where message_id = old.id returning * into a;
  if found then update public.chat_identity_state set n = n - 1, agg = (agg - public.chat_id_hash(a.message_id, a.thread_user, a.sender, a.client_id) + 4611686018427387904) % 4611686018427387904 where id = 1; end if;
  return old;
end $$;
revoke all on function public.chat_ids_track_ins(), public.chat_ids_track_del() from public, anon, authenticated;

do $mig$
declare had_col boolean; had_mig boolean; st public.chat_identity_state%rowtype; l record; extra bigint; diff bigint;
begin
  had_col := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id');
  had_mig := exists (select 1 from public.schema_migrations where version = '20261221_01_chat_client_ids');
  select * into st from public.chat_identity_state where id = 1;
  if not had_col then alter table public.support_messages add column client_id uuid; end if;
  if st.id is null then
    if had_mig or exists (select 1 from public.chat_client_id_archive) then
      -- the feature was installed before but its ledger state is gone: nothing can be verified
      insert into public.chat_identity_state (state, col_lost, note) values ('lost', not had_col, 'ledger state missing at re-apply');
    else
      -- first install (also when the column was prebuilt for a concurrent index): record what exists, then trust it
      insert into public.chat_identity_state (state) values ('intact');
      insert into public.chat_client_id_archive (message_id, thread_user, sender, client_id)
        select id, thread_user, sender, client_id from public.support_messages where client_id is not null on conflict do nothing;
      select * into l from public.chat_ledger_now();
      update public.chat_identity_state set n = l.n, agg = l.agg, col_attnum = public.chat_col_attnum() where id = 1;
    end if;
  else
    -- put archived references back on their own messages (same id, thread and sender only)
    update public.support_messages m set client_id = a.client_id from public.chat_client_id_archive a
      where m.id = a.message_id and m.thread_user = a.thread_user and m.sender = a.sender and m.client_id is null;
    select * into l from public.chat_ledger_now();
    select count(*) into extra from public.support_messages m left join public.chat_client_id_archive a on a.message_id = m.id
      where m.client_id is not null and (a.message_id is null or a.client_id <> m.client_id);
    if st.state = 'lost' then
      -- sticky; sprint 6: a column absent at this re-apply is recorded as lost too, so recovery never trusts the column
      -- recreated here (it holds only what the possibly incomplete ledger could restore)
      update public.chat_identity_state set col_lost = col_lost or not had_col, at = now(),
        note = coalesce(note, '') || case when had_col then ' | re-applied while lost' else ' | re-applied while lost; column was absent' end where id = 1;
    elsif l.n is distinct from st.n or l.agg is distinct from st.agg or l.bad > 0 or extra > 0 then
      update public.chat_identity_state set state = 'lost', col_lost = col_lost or not had_col, at = now(),
        note = format('re-apply: ledger %s/%s vs baseline %s/%s, %s bad mappings, %s unrecorded', l.n, l.agg, st.n, st.agg, l.bad, extra) where id = 1;
    else
      -- verified. Entries whose message no longer exists (e.g. deleted while the feature was removed) cannot point at a
      -- stored message any more: drop them from the ledger and the baseline together.
      with gone as (delete from public.chat_client_id_archive a where not exists (select 1 from public.support_messages m where m.id = a.message_id) returning *)
      select count(*), coalesce(sum(public.chat_id_hash(message_id, thread_user, sender, client_id)), 0) % 4611686018427387904 into l.n, l.agg from gone;
      update public.chat_identity_state set state = 'intact', n = n - l.n, agg = (agg - l.agg + 4611686018427387904) % 4611686018427387904,
        col_attnum = public.chat_col_attnum(), at = now(), note = null where id = 1;
    end if;
  end if;
end $mig$;

drop trigger if exists chat_ids_track_ins on public.support_messages;
create trigger chat_ids_track_ins after insert on public.support_messages for each row execute function public.chat_ids_track_ins();
drop trigger if exists chat_ids_track_del on public.support_messages;
create trigger chat_ids_track_del after delete on public.support_messages for each row execute function public.chat_ids_track_del();

create unique index if not exists support_messages_client on public.support_messages (thread_user, client_id) where client_id is not null;

-- 'intact' unless the ledger says references were lost
create or replace function public.chat_ids_intact() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select state = 'intact' from public.chat_identity_state where id = 1), false) $$;
revoke all on function public.chat_ids_intact() from public, anon, authenticated;

-- Explicit, verified recovery (database owner only; never called by the app). Returns what it did.
-- Sprint 7: recovery always proves the ORIGINAL baseline. The candidate ledger is the archive plus, only when the live
-- column is the very column the ledger was verified against (same attnum, never recorded lost), live references the
-- archive does not have. It is accepted only if, in both directions:
--   * no live non-null reference conflicts with an archived one (same message, different id), and no live reference
--     outside the candidate exists (an untrusted column's unrecorded values are conflicts, not evidence);
--   * the candidate's count and hash sum equal the original baseline n/agg (so every original mapping survived:
--     an unchanged column number alone proves nothing) and every candidate mapping points at its own message.
-- Otherwise it changes nothing and says why; the status functions keep answering 'unknown'.
create or replace function public.chat_identity_recover() returns text language plpgsql security definer set search_path = public as $$
declare st public.chat_identity_state%rowtype; l record; has_col boolean; trusted boolean; conflicts bigint := 0; foreign_refs bigint := 0;
        cand_n bigint; cand_agg bigint; extra_n bigint := 0; extra_agg bigint := 0;
begin
  select * into st from public.chat_identity_state where id = 1 for update;
  if st.id is null then return 'no ledger state: restore the database from a backup'; end if;
  if st.state <> 'lost' then return 'nothing to recover: ' || st.state; end if;
  if st.n is null then return 'still lost: no baseline to verify against; restore from a backup'; end if;
  has_col := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id');
  trusted := has_col and not st.col_lost and st.col_attnum is not null and st.col_attnum = public.chat_col_attnum();
  select * into l from public.chat_ledger_now();
  if has_col then
    -- archived mapping vs live value on the same message: a different non-null id is a conflict
    select count(*) into conflicts from public.chat_client_id_archive a join public.support_messages m on m.id = a.message_id
      where m.client_id is not null and m.client_id <> a.client_id;
    -- live references with no archived mapping: evidence only from the trusted original column
    select count(*), coalesce(sum(public.chat_id_hash(m.id, m.thread_user, m.sender, m.client_id)), 0) % 4611686018427387904
      into extra_n, extra_agg from public.support_messages m
      where m.client_id is not null and not exists (select 1 from public.chat_client_id_archive a where a.message_id = m.id);
    if not trusted then foreign_refs := extra_n; extra_n := 0; extra_agg := 0; end if;
  end if;
  if conflicts > 0 or foreign_refs > 0 then
    return format('still lost: %s live references conflict with the ledger and %s live references are unrecorded in an untrusted column - resolve them from a verified backup first', conflicts, foreign_refs);
  end if;
  cand_n := l.n + extra_n; cand_agg := (l.agg + extra_agg) % 4611686018427387904;
  if cand_n <> st.n or cand_agg <> st.agg or l.bad > 0 then
    return format('still lost: ledger %s/%s (with %s trusted live references), original baseline %s/%s, %s bad mappings - restore the missing mappings into chat_client_id_archive from a backup',
      cand_n, cand_agg, extra_n, st.n, st.agg, l.bad);
  end if;
  if not has_col then
    update public.chat_identity_state set state = 'removed', col_lost = false, at = now(), note = 'recovered: ledger matches; re-apply the migration' where id = 1;
    return 'ledger verified; re-apply the migration to restore references';
  end if;
  insert into public.chat_client_id_archive (message_id, thread_user, sender, client_id)
    select id, thread_user, sender, client_id from public.support_messages m
    where m.client_id is not null and not exists (select 1 from public.chat_client_id_archive a where a.message_id = m.id);
  update public.support_messages m set client_id = a.client_id from public.chat_client_id_archive a
    where m.id = a.message_id and m.thread_user = a.thread_user and m.sender = a.sender and m.client_id is null;
  -- revalidate inside the same transaction: every archived mapping is now on its live row and the baseline holds
  select * into l from public.chat_ledger_now();
  if l.n <> st.n or l.agg <> st.agg or l.bad > 0 or exists (select 1 from public.chat_client_id_archive a join public.support_messages m on m.id = a.message_id where m.client_id is distinct from a.client_id)
     or exists (select 1 from public.support_messages m left join public.chat_client_id_archive a on a.message_id = m.id where m.client_id is not null and a.message_id is null) then
    raise exception 'chat identity recovery: revalidation failed; nothing was changed';
  end if;
  update public.chat_identity_state set state = 'intact', col_lost = false, col_attnum = public.chat_col_attnum(), at = now(),
    note = case when extra_n > 0 then format('recovered: %s mappings from the original column; matches the original baseline', extra_n) else 'recovered: ledger matches the original baseline' end where id = 1;
  return case when extra_n > 0 then format('recovered: %s mappings from the original column; ledger matches the original baseline', extra_n) else 'recovered: ledger matches the original baseline; references restored' end;
end $$;
revoke all on function public.chat_identity_recover() from public, anon, authenticated;

create or replace function public.send_team_message(p_body text, p_topic text, p_client_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v text := btrim(coalesce(p_body, '')); v_id bigint; topic text;
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  if p_client_id is null then return 'bad_client_id'; end if;
  perform pg_advisory_xact_lock(hashtext('chat:' || auth.uid()::text));
  -- the same attempt again: answer with the stored message, store nothing, notify nobody
  select id into v_id from public.support_messages where thread_user = auth.uid() and client_id = p_client_id and sender = 'visitor';
  if v_id is not null then return 'ok:' || v_id; end if;
  if exists (select 1 from public.support_messages where thread_user = auth.uid() and client_id = p_client_id) then return 'bad_client_id'; end if;
  -- sprint 6: while the references are not intact an unmatched reference may belong to a stored message whose link was
  -- lost; storing it again could duplicate it, so nothing is stored or notified until a verified recovery
  if not public.chat_ids_intact() then return 'unknown'; end if;
  if char_length(v) < 1 then return 'empty'; end if;
  if char_length(v) > 1000 then return 'too_long'; end if;
  if coalesce(p_topic, '') not in ('general', 'trip', 'booking', 'medical', 'safety') then return 'bad_topic'; end if;
  if v ~* '(https?://|www\.)' then return 'no_links'; end if;
  if (select count(*) from public.support_messages where thread_user = auth.uid() and sender = 'visitor'
      and created_at > now() - interval '1 hour') >= 20 then return 'rate_limited'; end if;
  insert into public.support_messages (thread_user, sender, topic, body, client_id) values (auth.uid(), 'visitor', p_topic, v, p_client_id) returning id into v_id;
  update public.support_messages set read_at = now() where thread_user = auth.uid() and sender = 'team' and read_at is null;
  perform public.audit('visitor', 'chat.send', 'support_messages', v_id::text, jsonb_build_object('topic', p_topic));
  select value into topic from public.app_settings where key = 'ntfy_topic';
  if topic is not null and topic <> '' then
    begin
      perform net.http_post(url := 'https://ntfy.sh', body := jsonb_build_object('topic', topic,
        'title', 'Yalla · New team chat message (' || p_topic || ')',
        'message', 'A visitor wrote in the Yalla team chat. Open the dashboard to reply.',
        'priority', case when p_topic in ('medical', 'safety') then 4 else 3 end,
        'click', 'https://tamerrrabee-sketch.github.io/yalla-app/admin.html'), headers := '{"Content-Type":"application/json"}'::jsonb);
    exception when others then null;
    end;
  end if;
  return 'ok:' || v_id;
end $$;
revoke all on function public.send_team_message(text, text, uuid) from public, anon;
grant execute on function public.send_team_message(text, text, uuid) to authenticated;

create or replace function public.team_reply(p_user uuid, p_body text, p_client_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_body, '')); v_id bigint; v_topic text; v_me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.is_admin() then return 'forbidden'; end if;
  if p_client_id is null then return 'bad_client_id'; end if;
  perform pg_advisory_xact_lock(hashtext('chat-team:' || p_user::text));
  select id into v_id from public.support_messages where thread_user = p_user and client_id = p_client_id and sender = 'team';
  if v_id is not null then return 'ok:' || v_id; end if;
  if exists (select 1 from public.support_messages where thread_user = p_user and client_id = p_client_id) then return 'bad_client_id'; end if;
  if not public.chat_ids_intact() then return 'unknown'; end if;   -- sprint 6: same rule as send_team_message
  if char_length(v) < 1 then return 'empty'; end if;
  if char_length(v) > 1000 then return 'too_long'; end if;
  select topic into v_topic from public.support_messages where thread_user = p_user order by created_at desc limit 1;
  if v_topic is null then return 'no_thread'; end if;
  insert into public.support_messages (thread_user, sender, topic, body, team_member, client_id) values (p_user, 'team', v_topic, v, split_part(v_me, '@', 1), p_client_id) returning id into v_id;
  perform public.audit('team', 'chat.reply', 'support_messages', v_id::text, jsonb_build_object('topic', v_topic));
  return 'ok:' || v_id;
end $$;
revoke all on function public.team_reply(uuid, text, uuid) from public, anon;
grant execute on function public.team_reply(uuid, text, uuid) to authenticated;

-- Exact lookups by reference: independent of how long the history is (the thread reads are capped at 200 / 500 rows).
create or replace function public.my_message_status(p_client_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_id bigint;
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  select id into v_id from public.support_messages where thread_user = auth.uid() and client_id = p_client_id and sender = 'visitor';
  if v_id is not null then return 'ok:' || v_id; end if;
  return case when public.chat_ids_intact() then 'missing' else 'unknown' end;   -- a lost identity is never 'missing'
end $$;
revoke all on function public.my_message_status(uuid) from public, anon;
grant execute on function public.my_message_status(uuid) to authenticated;

create or replace function public.team_reply_status(p_user uuid, p_client_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.is_admin() then return 'forbidden'; end if;
  select id into v_id from public.support_messages where thread_user = p_user and client_id = p_client_id and sender = 'team';
  if v_id is not null then return 'ok:' || v_id; end if;
  return case when public.chat_ids_intact() then 'missing' else 'unknown' end;
end $$;
revoke all on function public.team_reply_status(uuid, uuid) from public, anon;
grant execute on function public.team_reply_status(uuid, uuid) to authenticated;

insert into public.schema_migrations (version) values ('20261221_01_chat_client_ids') on conflict do nothing;
commit;
notify pgrst, 'reload schema';   -- let PostgREST discover the new functions (see the runbook for the discovery check)
