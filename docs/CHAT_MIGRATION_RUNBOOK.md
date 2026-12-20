# Chat message references: staging runbook (20261221_01, 20261221_02)

Both migrations are **local drafts**. Nothing here may run against a hosted database without the owner's separate approval. Run every step first on an **isolated staging project restored from a populated backup**. Use only synthetic visitor, provider and staff accounts, and an isolated notifier topic.

## What the migrations change

- **20261221_01_chat_client_ids**
  - Adds `support_messages.client_id`, unique per thread.
  - Adds 3-argument send and reply functions that store at most one message per reference.
  - Adds exact status lookups.
  - Adds an **identity ledger**. Triggers record every reference in `chat_client_id_archive` when its message is stored, and remove it when the message is deleted. They also keep an immutable baseline (count plus a sum of per-row hashes over message id, thread, sender and client id) in `chat_identity_state`. Nothing else ever moves that baseline.
  - Adds `chat_identity_recover()`: an explicit, verified recovery. Only the database owner can run it, by hand.
  - Additive only. The 2-argument functions are unchanged.
- **20261221_02_chat_history_pages**
  - Adds newest-first, paginated history: `my_team_messages_page` and `team_thread_page`.
  - Additive only. The capped legacy lists are unchanged.

## Rollback policy

**Roll back the app, not the schema.** Older apps keep calling the unchanged 2-argument functions and the capped lists, and every stored reference is kept.

`supabase/rollbacks/20261221_01_chat_client_ids.down.sql` is **not** an app rollback. It runs in two transactions:

1. **Verify.** It checks the ledger against the baseline and the live column. A mismatch is committed as `lost`, which is sticky, and nothing is removed.
2. **Guarded removal.** It refuses unless all of these hold:
   - `yalla.chat_identity_removal = 'archive-and-remove'` is set;
   - the column still exists (a second removal is refused);
   - the ledger is `intact`.

   It then re-verifies under a `SHARE ROW EXCLUSIVE` lock and removes the column, the new functions and the insert trigger. The ledger, the delete trigger and the baseline stay. It never rewrites the baseline.

Re-applying 01 puts archived references back onto their own messages (same id, thread and sender). It then verifies four things:
- the ledger count and hash sum against the baseline;
- every surviving mapping against its message;
- that no live reference is missing from the ledger;
- the earlier state.

It says `intact` only if all of these pass and the state was not `lost`. A loss stays `lost` through any number of later removals and re-applies. If the column is absent at a re-apply, that is recorded as column loss even when the state was already `lost` (sprint 6), so recovery never trusts the column re-created there.

While the state is not `intact`:
- the status functions answer `unknown`, never `missing`, for anything they cannot find;
- the reference-bearing writes (`send_team_message(p_body,p_topic,p_client_id)` and `team_reply(p_user,p_body,p_client_id)`) store nothing for an unmatched reference, old or new. They notify and audit nothing and answer `unknown`; an exact stored match still answers `ok:<id>`.

So neither the apps nor a direct call can duplicate a message whose link was lost. Both apps keep such an attempt unresolved with its text, and pause new replies until recovery. The two-argument functions are unchanged for older app versions.

**Clearing `lost`** happens only through `select public.chat_identity_recover();`, and only by reproducing the **original** baseline (sprint 7). The candidate ledger is the archive, plus live references that have no archived mapping. Those live references count only when the live column is the very column the ledger was verified against: the same `attnum` in `chat_identity_state.col_attnum`, never recorded lost. Recovery succeeds only when all of these hold:
- **No conflict:** no live non-null id differs from the archived id of the same message.
- **Nothing unexplained:** no unrecorded live reference sits in an untrusted column.
- **Baseline reproduced:** the candidate's count and hash sum equal the original baseline. An unchanged column number alone proves nothing.
- **Correct targets:** every mapping points at its own message.

It then restores the references and revalidates in the same transaction. Otherwise it reports `still lost` with the reason and changes nothing.

Missing mappings have to be restored into `chat_client_id_archive` from a verified backup, and conflicting live values corrected, before recovery can succeed. If there is no baseline at all, only a database restore helps.

## Transaction boundaries and locks

- **01 is one transaction.** It has its own `begin`/`commit`, with `lock_timeout = 5s` and `statement_timeout = 120s`. Apply it with `psql -X -v ON_ERROR_STOP=1 -f` and **without** `-1`, so there is exactly one boundary. Any failure rolls the whole file back. The local fixture includes a late failure that leaves the column absent and the state unchanged.
  - `ADD COLUMN` without a default is metadata-only, but needs a brief `ACCESS EXCLUSIVE` lock.
  - The non-concurrent unique index holds a `SHARE` lock that blocks writes while it builds. Measure the time on the staging copy with `\timing`.
  - The insert trigger updates one ledger-state row. This serialises chat inserts across threads by a few microseconds each, which is fine at chat volume. Measure it on staging.
- **Optional prebuilt index**, if the build is too slow for the agreed window. Do this **before** 01, as separate statements outside any transaction:
  ```sql
  alter table public.support_messages add column if not exists client_id uuid;   -- metadata-only, brief lock
  create unique index concurrently if not exists support_messages_client
    on public.support_messages (thread_user, client_id) where client_id is not null;
  ```
  Then run 01. It treats a prebuilt, empty column as a first install: it records what exists and sets `intact`, and the `if not exists` skips the index. Check that the concurrent build ended valid: `select indisvalid from pg_index where indexrelid = 'support_messages_client'::regclass;`
- If the lock timeout fires, the transaction rolls back and nothing is half-applied. Retry in a quieter minute.
- **02** creates functions only, in its own transaction.
- **The removal script** needs a quiet window: announce it, stop staff replies, and check `pg_stat_activity` shows no open transactions on `support_messages`. Its step 2 then blocks writes with its table lock.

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
3. **Apply** with `psql -X -v ON_ERROR_STOP=1 -f …` (no `-1`: each file is its own single transaction), 01 then 02.
4. **Verify the ledger and schema:**
   ```sql
   select state, n, note from public.chat_identity_state;                    -- intact, n = number of references
   select * from public.chat_ledger_now();                                  -- n and agg equal the baseline, bad = 0
   select version from public.schema_migrations where version like '20261221_%';   -- both rows
   select proname, pg_get_function_identity_arguments(oid), prosecdef from pg_proc
    where proname in ('send_team_message','team_reply','my_message_status','team_reply_status',
                      'my_team_messages_page','team_thread_page') order by 1, 2;  -- old 2-arg + new, all SECURITY DEFINER
   select has_function_privilege('anon', 'public.my_message_status(uuid)', 'execute');   -- false
   ```
5. **Check that PostgREST discovered the functions.**
   - The migrations end with `notify pgrst, 'reload schema'`.
   - In the staging project, call each RPC through the REST API with a synthetic visitor and a synthetic staff token, using both the old and the new argument shapes:
     - `send_team_message`: `{p_body, p_topic}` and `{p_body, p_topic, p_client_id}`
     - `team_reply`: `{p_user, p_body}` and `{p_user, p_body, p_client_id}`
     - `my_message_status`: `{p_client_id}`; `team_reply_status`: `{p_user, p_client_id}`
     - `my_team_messages_page`: `{p_before, p_limit}`; `team_thread_page`: `{p_user, p_before, p_limit}`
   - Each call must return a result, not `PGRST202`. A client that sees `PGRST202` stays in legacy mode until the page reloads, so a cache that has not refreshed means "no automatic confirmation", not duplicates.
6. **Rehearse.**
   - Old app and new app side by side.
   - Two devices for one staff account.
   - A committed message whose response is lost, using a proxy to drop it: it must reconcile to the same row on both roles.
   - The app-only rollback.
   - On a second copy only, with separate approval: confirmed removal, then re-apply, with `state = intact` and the same reconciliation. Also try a second removal, which must be refused.
7. **Sign off** with the owner before anything else.

## Local evidence

- `supabase/tests/chat_identity_rollback.sh`: a populated fixture with 650 earlier rows. It checks both roles through scenarios A–H:
  - A: the app-only rollback;
  - B: confirmed removal, then re-apply twice, with a second removal refused;
  - C: the column dropped by hand while the ledger was kept (verified restore);
  - D: the ledger lost with the column (sticky `lost` and `unknown`, a refused removal, and recovery only after the mappings are restored);
  - E: one mapping missing after a removal;
  - F: one mapping missing while the column is live (removal records `lost`, then recovery from the column);
  - G: a repeated removal before re-apply;
  - H: a late failure during re-apply (all or nothing);
  - I/J (sprint 6): a visitor or team mapping missing, loss detected while the column is live, then the column lost and re-applied. Column loss is recorded, recovery refuses and keeps the original baseline, and the original-reference retry stores nothing. After the mapping is restored from a backup, recovery gives back the original rows, with unchanged counts.
  - K: direct reference-bearing calls while lost store, notify and audit nothing;
  - L: a column dropped and re-created by hand while lost is not trusted;
  - M/M2 (sprint 7): a visitor or team mapping **and** its live value lost on the same original column. Recovery refuses because the baseline is not reproduced, and retries store, notify and audit nothing. Restoring the mapping recovers the original row.
  - N/N2: the original mapping is restored but the live row carries a conflicting id. Recovery refuses until the live value is corrected, then gives back the original row.

  With `OLD_REF=797d678` it reproduces the earlier false recoveries; with `OLD_REF=48f4fec` it reproduces the later-loss false recovery and the direct-call duplicates; with `OLD_REF=cee796f` it reproduces the same-column and conflicting-restore false recoveries.
- `supabase/tests/chat_client_ids_test.sql`
- `supabase/tests/chat_history_pages_test.sql`

All three run in `supabase/tests/run_local.sh`.
