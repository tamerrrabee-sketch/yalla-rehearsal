-- Rollback of 20261221_01_chat_client_ids.sql. Messages stay; only the client reference and the new functions go.
-- After this, the app falls back to "the person decides" for an unconfirmed send.
drop function if exists public.team_reply_status(uuid, uuid);
drop function if exists public.my_message_status(uuid);
drop function if exists public.team_reply(uuid, text, uuid);
drop function if exists public.send_team_message(text, text, uuid);
drop index if exists public.support_messages_client;
alter table public.support_messages drop column if exists client_id;
