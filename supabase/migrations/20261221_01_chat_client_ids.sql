-- Retest 2 (H8B): a stable per-message client reference for team chat, enforced by the server.
-- LOCAL DRAFT - needs the owner's separate approval before it is applied to staging, and is not to be applied to
-- production as part of this repair. The app works with or without it: without it, an unconfirmed send is never
-- resolved automatically (the person decides after looking at the conversation).
--
-- What it adds (nothing existing changes, so it is safe to run more than once and easy to roll back):
--   support_messages.client_id uuid, unique per thread when present
--   send_team_message(p_body, p_topic, p_client_id)  visitor send; repeating the same p_client_id stores nothing new
--   team_reply(p_user, p_body, p_client_id)           team reply; same rule
--   my_message_status(p_client_id)                    'ok:<id>' if this visitor's message with that reference exists, else 'missing'
--   team_reply_status(p_user, p_client_id)            the same for a team reply in a thread (admins only)
-- The two-argument functions stay as they are for older app versions.
-- ROLLBACK (sprint 4): the supported rollback is the APP ONLY (older UI against this schema): the schema is additive
-- and the two-argument functions are unchanged, so an older app works as before and every stored reference is kept.
-- supabase/rollbacks/20261221_01_chat_client_ids.down.sql is NOT an app rollback: it refuses to run unless explicitly
-- confirmed, and then first archives every reference (identity ledger below) so that re-applying this file restores
-- them and verifies the restore by count and checksum. If references were ever lost without that archive, the ledger
-- says 'lost' and the status functions answer 'unknown' (never 'missing') for any reference they cannot find, so no
-- client treats a lost identity as proof that a message was never stored.
-- Staging plan: docs/CHAT_MIGRATION_RUNBOOK.md (transaction, locks, ledger/checksum checks, PostgREST discovery).

begin;
set local lock_timeout = '5s';        -- never queue behind long transactions while holding up chat traffic
set local statement_timeout = '120s';

-- Identity ledger: survives any removal of the feature. Only the owner and security-definer functions touch it.
create table if not exists public.chat_client_id_archive (
  message_id bigint primary key, thread_user uuid not null, sender text not null, client_id uuid not null,
  archived_at timestamptz not null default now());
create table if not exists public.chat_identity_state (
  id int primary key default 1 check (id = 1),
  state text not null check (state in ('intact', 'removed', 'lost')),
  archived int, archived_sum text, restored int, restored_sum text, at timestamptz not null default now());
alter table public.chat_client_id_archive enable row level security;
alter table public.chat_identity_state enable row level security;
revoke all on public.chat_client_id_archive, public.chat_identity_state from public, anon, authenticated;

do $mig$
declare had_col boolean; st public.chat_identity_state%rowtype; n_arch int; sum_arch text; n_rest int;
begin
  had_col := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id');
  select * into st from public.chat_identity_state where id = 1;
  if not had_col then
    alter table public.support_messages add column client_id uuid;
  end if;
  -- restore references archived by the guarded removal (only onto the same message, thread and sender)
  update public.support_messages m set client_id = a.client_id
    from public.chat_client_id_archive a
    where m.id = a.message_id and m.thread_user = a.thread_user and m.sender = a.sender and m.client_id is null;
  if st.id is null then
    -- first install: if the column already existed (installed before this ledger), references are intact
    insert into public.chat_identity_state (state) values ('intact');
  elsif st.state = 'removed' or not had_col then
    -- verify the ledger is untouched since the removal (count and checksum of the whole archive) and that every archived
    -- reference whose message still exists is back on that message (messages deleted since then cannot be duplicated)
    select count(*), coalesce(md5(string_agg(a.message_id || ':' || a.client_id, ',' order by a.message_id)), '')
      into n_arch, sum_arch from public.chat_client_id_archive a;
    select count(*) into n_rest from public.chat_client_id_archive a join public.support_messages m on m.id = a.message_id
      where m.client_id is distinct from a.client_id;   -- references NOT restored
    update public.chat_identity_state set
      state = case when st.state = 'removed' and n_arch = coalesce(st.archived, -1) and sum_arch = coalesce(st.archived_sum, '') and n_rest = 0 then 'intact' else 'lost' end,
      restored = n_arch - n_rest, restored_sum = sum_arch, at = now()
      where id = 1;
  end if;
end $mig$;

create unique index if not exists support_messages_client on public.support_messages (thread_user, client_id) where client_id is not null;

-- 'intact' unless the ledger says references were lost
create or replace function public.chat_ids_intact() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select state = 'intact' from public.chat_identity_state where id = 1), false) $$;
revoke all on function public.chat_ids_intact() from public, anon, authenticated;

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
