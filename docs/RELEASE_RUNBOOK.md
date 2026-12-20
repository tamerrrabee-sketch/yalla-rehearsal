# Yalla staged release runbook (short)

Every stage needs the owner's explicit approval.

**Important: merging (pushing) to `main` automatically starts a publish.** The Pages workflow (`pages.yml`) runs on every push to `main` and on manual dispatch. Approval therefore cannot be only a step in this runbook; it is enforced in the workflow:

- **Both suites, same commit.** The browser suite (`test.yml`) and the database suite (`db-tests.yml`) run on the pushed SHA. `deploy` needs both, both `success`, and `refs/heads/main`. A failed, skipped or cancelled suite, or any other ref, never reaches `deploy`.
- **Owner approval immediately before publishing.** `deploy` runs in the GitHub environment `production`. **One-time owner setting (not done by this candidate):** Settings → Environments → `production` → *Required reviewers* = the owner, and *Deployment branches* = `main` only. With that set, GitHub pauses every publish (and every rollback) until the owner approves it; the paused run shows the SHA being published. If the environment has no reviewer, the job does not wait, so this setting is a release prerequisite.
- **Release prerequisites (`tools/release/prepare.sh`).** These run before anything is uploaded or published, and any failure blocks the release:
  - **Stale guard:** the tested SHA must still be the head of `main`. An older run or rerun cannot publish over a newer commit.
  - **Previous release:** `git ls-remote` exit 0 means `gh-pages` exists and must be fetched (a fetch error blocks). Exit 2 means it is confirmed absent, which is allowed only with the owner-approved bootstrap policy. Any other result (transport or auth error) blocks.
  - **Rollback pair:** previous live app + current worker policy (`tools/make_rollback.mjs`), verified by `tools/release/verify.mjs`:
    - the old `index.html` and entry bundle are byte-identical;
    - the worker is a `-rb-` worker of the same major version;
    - the worker is identical to the current policy outside SHELL/VERSION.
  - **Release manifest** `release-manifest.json` (also published as `release.json`): source SHA, run id and attempt, previous `gh-pages` commit and its source SHA, worker versions, and file digests of the site and the pair.
- **Upload before publish.** `site`, `rollback-site` and the manifest are uploaded as `release-<sha>-<attempt>` with `if-no-files-found: error`; a failed upload stops the job before publishing. After publishing, the job reads `gh-pages:release.json` back and fails unless it names this SHA.
- **Deterministic retry.** Rerunning a failed run repeats every check. After a successful publish, a rerun of the same SHA finds it live and publishes nothing. A rerun of an older SHA is refused as stale.
- **Bootstrap policy (new site only).** The repository variable `YALLA_BOOTSTRAP_POLICY=approved-first-release` is set by the owner **only** for a genuinely new site with no `gh-pages` branch, and removed after that first release. Yalla already has a live site, so it must stay unset here: an absent `gh-pages` then blocks the release instead of silently publishing without a rollback.

`tests/release_gate_check.py` checks all of this without running a workflow. It evaluates the `deploy` condition for every ref/result combination and rejects 22 rule-breaking mutations of the workflows. It also runs `prepare.sh` and `verify.mjs` against throw-away git repositories for:
- fetch, transport and auth errors;
- absent `gh-pages`, with and without the policy;
- a stale rerun;
- an invalid pair;
- an empty site;
- an already-live rerun;
- the rollback refusals.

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
1. Confirm that `production` has the owner as required reviewer and that `YALLA_BOOTSTRAP_POLICY` is unset.
2. Merge the approved SHA to `main`. **This starts the publish.** Both suites run on that SHA, then `deploy` waits for the owner's approval in the `production` environment.
3. Approve only when the run's SHA is the approved one.
   - A manual dispatch goes through the same gate.
   - Note the run id and attempt. The `release-<sha>-<attempt>` artifact holds the site, the rollback pair and the manifest.
4. Verify the canonical URL `https://tamerrrabee-sketch.github.io/yalla-app/`:
   - `sw.js` version;
   - no page errors;
   - offline entry;
   - a share link opened on a phone.
5. Tell users to close and reopen the app (or tap "Update now").

## 3. Rollback (if needed; owner approval)
- **App, recorded pair (preferred):** Actions → *Roll back the web app (owner approved)* → Run workflow on `main` with `source_sha`, `run_id` and `run_attempt` of the live release. The workflow is manual only and waits for the owner's approval in `production`. It publishes nothing unless `verify.mjs rollback` confirms all of these:
  - the artifact's manifest names that SHA;
  - that SHA is the one live now (`gh-pages:release.json`), and the live site is not already a rollback;
  - the pair's files and worker hash are unchanged since they were recorded;
  - the pair is a valid `-rb-` pair built from the current worker policy.

  It then publishes `rollback-site` with a `release.json` marking `rollback_of`.
- **App, source-revert path:** use this when there is no recorded pair (a bootstrap release, an expired 90-day artifact, or a refused verification). Run `git revert <release>` on a branch, review it, and merge it to `main`. The normal gate then runs: both suites, owner approval, a fresh pair and a fresh manifest. Never republish an old `sw.js` (`docs/ROLLBACK.md`).
- **Database:** keep the schema. The chat migrations are additive and the older functions are unchanged. Do **not** run `20261221_01_chat_client_ids.down.sql` as an app rollback; it refuses unless explicitly confirmed, and archives references first.

## 4. iOS / Android (separate approval)
- On physical devices, check: install and update, offline routes, camera QR, share sheet and clipboard, chat across sessions, SOS controls, screen readers, large text, RTL, and reduced motion.
- Confirm signing, artifact versions and store approval separately.

## 5. Rollback rehearsal (before the first gated release; owner approval; no live site touched)
Rehearse in a **fork or a throw-away repository** with Pages on and its own `production` environment, never on `tamerrrabee-sketch/yalla-app`:
1. Set the owner (or a test reviewer) as the required reviewer on `production`. Set `YALLA_BOOTSTRAP_POLICY=approved-first-release` once, push release A, approve it, then unset the variable.
2. Push release B and approve it. Check that the run uploaded `release-<B>-1`, that the manifest names A as `previous.source_sha`, and that the published `release.json` names B.
3. Re-run B's deploy job: it must say "already live" and publish nothing.
4. Push C, then re-run B's deploy: it must be refused as stale. Do not approve C yet; reject it.
5. Run *Roll back the web app* with B's SHA, run id and attempt, and approve. The site must serve A's entry bundle with a `yalla-vNN-rb-…` worker. An open tab on B must keep working offline, then update.
6. Run the rollback again: it must be refused (the live site is already a rollback).
7. Recover by source revert: revert the rollback cause, merge, approve. Confirm the new manifest names the rollback as the previous release.
8. Record run ids, SHAs, worker versions and screenshots in the release notes. Delete the fork's Pages site afterwards.
