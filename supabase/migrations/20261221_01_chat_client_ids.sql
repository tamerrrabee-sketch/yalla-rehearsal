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
-- Rollback: supabase/rollbacks/20261221_01_chat_client_ids.down.sql

alter table public.support_messages add column if not exists client_id uuid;
create unique index if not exists support_messages_client on public.support_messages (thread_user, client_id) where client_id is not null;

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
  return coalesce('ok:' || v_id, 'missing');
end $$;
revoke all on function public.my_message_status(uuid) from public, anon;
grant execute on function public.my_message_status(uuid) to authenticated;

create or replace function public.team_reply_status(p_user uuid, p_client_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.is_admin() then return 'forbidden'; end if;
  select id into v_id from public.support_messages where thread_user = p_user and client_id = p_client_id and sender = 'team';
  return coalesce('ok:' || v_id, 'missing');
end $$;
revoke all on function public.team_reply_status(uuid, uuid) from public, anon;
grant execute on function public.team_reply_status(uuid, uuid) to authenticated;
