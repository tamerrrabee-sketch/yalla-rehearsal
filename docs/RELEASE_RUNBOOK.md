# Yalla staged release runbook (short)

Every stage needs the owner's explicit approval. Nothing below runs automatically. The Pages workflow publishes only from `main`, and only after the browser suite (`test.yml`) and the database suite (`db-tests.yml`) have passed on the same commit. `tests/release_gate_check.py` guards that rule.

## 0. Review branch (now)
- An independent retest of the exact SHA must pass.
- `tests/release_gate_check.py` passes.
- The full local suite passes, including `supabase/tests/run_local.sh`.

## 1. Isolated staging (separate approval)
1. Restore a populated backup into an isolated project, and prove the restore works (row counts and max ids).
2. Apply the SOS migration `20261220_01` and the chat migrations `20261221_01` and `20261221_02`, following `docs/CHAT_MIGRATION_RUNBOOK.md`: checksums, transaction, locks, ledger `intact`, and PostgREST discovery.
3. Rehearse with synthetic visitors, providers and staff only, and an isolated notifier:
   - old and new clients;
   - two-device staff pickup;
   - a lost response reconciling to the same row;
   - the app-only rollback;
   - booking and cancellation;
   - the SOS queue, receipt and acknowledgement as separate steps.
4. Agree staffed hours. Neither chat is an emergency channel.

## 2. Public web (separate approval)
1. Merge the approved SHA to `main`. The Pages workflow runs both suites on that SHA, verifies it, then publishes.
   - A manual dispatch goes through the same gate.
   - Keep the `release-<sha>` artifact. It holds the site and the matching rollback pair.
2. Verify the canonical URL `https://tamerrrabee-sketch.github.io/yalla-app/`:
   - `sw.js` version;
   - no page errors;
   - offline entry;
   - a share link opened on a phone.
3. Tell users to close and reopen the app (or tap "Update now").

## 3. Rollback (if needed; owner approval)
- **App:** publish the `rollback-site` from the release artifact, or rebuild it with `node tools/make_rollback.mjs <old dist> <out>` (see `docs/ROLLBACK.md`). Never republish an old `sw.js`.
- **Database:** keep the schema. The chat migrations are additive and the older functions are unchanged. Do **not** run `20261221_01_chat_client_ids.down.sql` as an app rollback; it refuses unless explicitly confirmed, and archives references first.

## 4. iOS / Android (separate approval)
- On physical devices, check: install and update, offline routes, camera QR, share sheet and clipboard, chat across sessions, SOS controls, screen readers, large text, RTL, and reduced motion.
- Confirm signing, artifact versions and store approval separately.
