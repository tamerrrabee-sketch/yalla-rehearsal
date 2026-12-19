-- Rollback of 20261221_02_chat_history_pages.sql (no data involved). Apps fall back to the capped legacy lists and
-- then never treat a missing row as proof of anything.
begin;
drop function if exists public.team_thread_page(uuid, bigint, int);
drop function if exists public.my_team_messages_page(bigint, int);
delete from public.schema_migrations where version = '20261221_02_chat_history_pages';
commit;
notify pgrst, 'reload schema';
