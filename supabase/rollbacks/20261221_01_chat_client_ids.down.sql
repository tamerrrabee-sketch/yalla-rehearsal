-- Removal of 20261221_01_chat_client_ids.sql. THIS IS NOT AN APP ROLLBACK.
-- To roll the app back, deploy the older app only: this schema is additive and the older functions are unchanged.
-- Run this only if the feature itself must be removed, after draining writes (see docs/CHAT_MIGRATION_RUNBOOK.md):
--   set yalla.chat_identity_removal = 'archive-and-remove';
--   \i supabase/rollbacks/20261221_01_chat_client_ids.down.sql
-- It archives every reference (message id, thread, sender, client id) with its count and checksum before removing
-- anything, all in one transaction. Re-applying the migration restores and verifies them. Messages are never touched.
begin;
do $g$ begin
  if coalesce(current_setting('yalla.chat_identity_removal', true), '') <> 'archive-and-remove' then
    raise exception 'Refusing to remove chat message references: this is not an app rollback. Roll back the app only. To remove the feature after draining writes: set yalla.chat_identity_removal = ''archive-and-remove''';
  end if;
end $g$;
set local lock_timeout = '5s';
lock table public.support_messages in share row exclusive mode;   -- no new messages while references are archived
do $a$ declare n int; s text; begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id') then
    insert into public.chat_client_id_archive (message_id, thread_user, sender, client_id)
      select id, thread_user, sender, client_id from public.support_messages where client_id is not null
      on conflict (message_id) do update set client_id = excluded.client_id, thread_user = excluded.thread_user, sender = excluded.sender, archived_at = now();
  end if;
  select count(*), coalesce(md5(string_agg(a.message_id || ':' || a.client_id, ',' order by a.message_id)), '')
    into n, s from public.chat_client_id_archive a;   -- the whole ledger: re-applying checks it is untouched
  insert into public.chat_identity_state (id, state, archived, archived_sum) values (1, 'removed', n, s)
    on conflict (id) do update set state = 'removed', archived = n, archived_sum = s, restored = null, restored_sum = null, at = now();
end $a$;
drop function if exists public.team_reply_status(uuid, uuid);
drop function if exists public.my_message_status(uuid);
drop function if exists public.team_reply(uuid, text, uuid);
drop function if exists public.send_team_message(text, text, uuid);
drop function if exists public.chat_ids_intact();
drop index if exists public.support_messages_client;
alter table public.support_messages drop column if exists client_id;
delete from public.schema_migrations where version = '20261221_01_chat_client_ids';
-- the archive and the ledger state stay: they are what makes re-applying safe
commit;
notify pgrst, 'reload schema';
