# Chat message references: staging runbook (20261221_01, 20261221_02)

Both migrations are **local drafts**. Nothing here may run against a hosted database without the owner's separate approval. Run every step first on an **isolated staging project restored from a populated backup**. Use only synthetic visitor, provider and staff accounts, and an isolated notifier topic.

## What the migrations change

- **20261221_01_chat_client_ids**
  - Adds `support_messages.client_id`, unique per thread.
  - Adds 3-argument send and reply functions that store at most one message per reference.
  - Adds exact status lookups.
  - Adds an **identity ledger**: `chat_client_id_archive` and `chat_identity_state`.
  - Additive only. The 2-argument functions are unchanged.
- **20261221_02_chat_history_pages**
  - Adds newest-first, paginated history: `my_team_messages_page` and `team_thread_page`.
  - Additive only. The capped legacy lists are unchanged.

## Rollback policy

**Roll back the app, not the schema.** Older apps keep calling the unchanged 2-argument functions and the capped lists, and every stored reference is kept.

`supabase/rollbacks/20261221_01_chat_client_ids.down.sql` is **not** an app rollback:
- It refuses to run unless `yalla.chat_identity_removal = 'archive-and-remove'` is set.
- When confirmed, it archives every reference with a count and checksum inside one transaction, under a `SHARE ROW EXCLUSIVE` lock on `support_messages`.
- Re-applying 01 restores the references and verifies them.
- If the ledger was tampered with, or the column was dropped without the archive, the ledger state becomes `lost`. The status functions then answer `unknown`, never `missing`, for anything they cannot find. Clients keep those attempts unresolved and never resend them.

## Transaction boundaries and locks

- **01** runs in one transaction with `lock_timeout = 5s` and `statement_timeout = 120s`.
  - `ALTER TABLE … ADD COLUMN` without a default is metadata-only, but needs a brief `ACCESS EXCLUSIVE` lock.
  - The unique index is built non-concurrently inside the transaction, which holds a `SHARE` lock that blocks writes while it builds.
  - Measure the time on the staging copy (`\timing`). If it exceeds the agreed window, build the index separately with `CREATE UNIQUE INDEX CONCURRENTLY` before running 01; the `if not exists` then skips it.
  - If the lock timeout fires, the whole transaction rolls back and nothing is half-applied. Retry in a quieter minute.
- **02** creates functions only, so it takes no table locks beyond the catalog.
- **The removal script** drains writes itself through its table lock, but only after in-flight sends have been allowed to finish.
  - Announce a quiet window first.
  - Stop staff replies.
  - Check `pg_stat_activity` shows no open transactions on `support_messages`.

## Steps on staging

1. **Back up and prove you can restore.**
   - Take a backup.
   - Restore it into a scratch database.
   - Compare `count(*)` and `max(id)` of `support_messages`, `sos_events` and `audit_log`.
2. **Record the file checksums** you approved:
   ```
   sha256sum supabase/migrations/20261221_01_chat_client_ids.sql supabase/migrations/20261221_02_chat_history_pages.sql
   ```
   Apply exactly those files. The `schema_migrations` row alone is not proof of which file ran.
3. **Apply** with `psql -X -v ON_ERROR_STOP=1 -1 -f …` (01 has its own `begin`/`commit`), then 02.
4. **Verify the ledger and schema:**
   ```sql
   select state from public.chat_identity_state;                             -- intact
   select version from public.schema_migrations where version like '20261221_%';   -- both rows
   select proname, pg_get_function_identity_arguments(oid), prosecdef from pg_proc
    where proname in ('send_team_message','team_reply','my_message_status','team_reply_status',
                      'my_team_messages_page','team_thread_page') order by 1, 2;  -- old 2-arg + new, all SECURITY DEFINER
   select has_function_privilege('anon', 'public.my_message_status(uuid)', 'execute');   -- false
   ```
5. **Check that PostgREST discovered the functions.**
   - The migrations end with `notify pgrst, 'reload schema'`.
   - In the staging project, call each RPC through the REST API with a synthetic visitor and a synthetic staff token, using both the old and the new argument shapes:
     - `send_team_message {p_body, p_topic}` and `{p_body, p_topic, p_client_id}`
     - the same pair for `team_reply`
     - `my_message_status`, `team_reply_status`
     - `my_team_messages_page`, `team_thread_page`
   - Each call must return a result, not `PGRST202`. A client that sees `PGRST202` stays in legacy mode until the page reloads, so a cache that has not refreshed means "no automatic confirmation", not duplicates.
6. **Rehearse.**
   - Old app and new app side by side.
   - Two devices for one staff account.
   - A committed message whose response is lost, using a proxy to drop it: it must reconcile to the same row on both roles.
   - The app-only rollback.
   - On a second copy only: confirmed removal, then re-apply, with `state = intact` and the same reconciliation.
7. **Sign off** with the owner before anything else.

## Local evidence

- `supabase/tests/chat_identity_rollback.sh`: a populated rollback fixture with 650 earlier rows. It covers the app-only rollback, the refused removal, confirmed removal and re-apply with no new row, notification or audit entry, and an identity loss that answers `unknown`.
- `supabase/tests/chat_client_ids_test.sql`
- `supabase/tests/chat_history_pages_test.sql`

All three run in `supabase/tests/run_local.sh`.
