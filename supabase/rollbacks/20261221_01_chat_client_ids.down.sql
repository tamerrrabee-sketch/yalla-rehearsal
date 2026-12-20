-- Removal of 20261221_01_chat_client_ids.sql. THIS IS NOT AN APP ROLLBACK.
-- To roll the app back, deploy the older app only: this schema is additive and the older functions are unchanged.
-- Run this only if the feature itself must be removed, after draining writes (see docs/CHAT_MIGRATION_RUNBOOK.md):
--   set yalla.chat_identity_removal = 'archive-and-remove';
--   \i supabase/rollbacks/20261221_01_chat_client_ids.down.sql
-- Sprint 5: the ledger (chat_client_id_archive) already holds every reference, written by a trigger when each message
-- was stored, with an immutable baseline. This script never rewrites that baseline.
--   Step 1 (own transaction): verify the ledger against the baseline and the live column. If it does not match, record
--           'lost' (sticky) and stop: nothing is removed.
--   Step 2 (own transaction): refuse unless confirmed, the column is still there (a second removal is refused) and the
--           ledger is intact; re-verify under a write-blocking lock; then remove the feature. Messages are untouched.

-- Step 1: verify, and make a mismatch durable
begin;
do $v$
declare st public.chat_identity_state%rowtype; l record; extra bigint; has_col boolean;
begin
  select * into st from public.chat_identity_state where id = 1 for update;
  has_col := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id');
  if st.id is null or st.state <> 'intact' or not has_col then return; end if;   -- step 2 refuses these
  select * into l from public.chat_ledger_now();
  execute 'select count(*) from public.support_messages m left join public.chat_client_id_archive a on a.message_id = m.id
           where m.client_id is not null and (a.message_id is null or a.client_id <> m.client_id)' into extra;
  if l.n is distinct from st.n or l.agg is distinct from st.agg or l.bad > 0 or extra > 0 then
    update public.chat_identity_state set state = 'lost', at = now(),
      note = format('removal check: ledger %s/%s vs baseline %s/%s, %s bad mappings, %s unrecorded', l.n, l.agg, st.n, st.agg, l.bad, extra) where id = 1;
  end if;
end $v$;
commit;

-- Step 2: guarded removal
begin;
set local lock_timeout = '5s';
do $g$
declare st public.chat_identity_state%rowtype;
begin
  if coalesce(current_setting('yalla.chat_identity_removal', true), '') <> 'archive-and-remove' then
    raise exception 'Refusing to remove chat message references: this is not an app rollback. Roll back the app only. To remove the feature after draining writes: set yalla.chat_identity_removal = ''archive-and-remove''';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'support_messages' and column_name = 'client_id') then
    raise exception 'Refusing: the feature is already removed (its references are kept in the ledger). Re-apply the migration first.';
  end if;
  select * into st from public.chat_identity_state where id = 1;
  if st.id is null or st.state <> 'intact' then
    raise exception 'Refusing: the reference ledger is not intact (%). Run select public.chat_identity_recover(); and resolve it first.', coalesce(st.state || ': ' || st.note, 'no ledger state');
  end if;
end $g$;
lock table public.support_messages in share row exclusive mode;   -- no new messages from here on
do $r$
declare st public.chat_identity_state%rowtype; l record; extra bigint;
begin
  select * into st from public.chat_identity_state where id = 1 for update;
  select * into l from public.chat_ledger_now();
  select count(*) into extra from public.support_messages m left join public.chat_client_id_archive a on a.message_id = m.id
    where m.client_id is not null and (a.message_id is null or a.client_id <> m.client_id);
  if l.n is distinct from st.n or l.agg is distinct from st.agg or l.bad > 0 or extra > 0 then
    raise exception 'Refusing: the reference ledger changed while removing; nothing was removed';
  end if;
  update public.chat_identity_state set state = 'removed', at = now(), note = 'removed by confirmed removal' where id = 1;   -- baseline n/agg untouched
end $r$;
drop trigger if exists chat_ids_track_ins on public.support_messages;   -- the delete trigger stays, so the ledger follows deletions
drop function if exists public.team_reply_status(uuid, uuid);
drop function if exists public.my_message_status(uuid);
drop function if exists public.team_reply(uuid, text, uuid);
drop function if exists public.send_team_message(text, text, uuid);
drop function if exists public.chat_ids_intact();
drop index if exists public.support_messages_client;
alter table public.support_messages drop column client_id;
delete from public.schema_migrations where version = '20261221_01_chat_client_ids';
commit;
notify pgrst, 'reload schema';
