# Yalla staged release runbook (short)

Every stage needs the owner's explicit approval.

**Important: merging (pushing) to `main` automatically starts a publish.** The Pages workflow (`pages.yml`) runs on every push to `main` and on manual dispatch. Approval therefore cannot be only a step in this runbook; it is enforced in the workflow:

- **Both suites, same commit.** The browser suite (`test.yml`) and the database suite (`db-tests.yml`) run on the pushed SHA. `build` needs both, both `success`, and `refs/heads/main`; `deploy` needs `build` to succeed and to say there is something to publish. A failed, skipped or cancelled suite, or any other ref, never reaches `deploy`.
- **Supported Pages deployment, never a branch push (sprint 6).** The site is deployed with `actions/upload-pages-artifact` + `actions/deploy-pages`. Nothing writes the `gh-pages` branch any more, and no job can write repository contents. **One-time owner setting:** Settings → Pages → *Source* = **GitHub Actions**. Until then a deployment does not take effect, and the read-back below fails the release instead of reporting success.
- **Owner approval immediately before deploying.** `deploy` (and `rollback.yml`) run in the GitHub environment `production`. **One-time owner setting (not done by this candidate):** Settings → Environments → `production` → *Required reviewers* = the owner, and *Deployment branches* = `main` only. With that set, GitHub pauses every deploy and every rollback until the owner approves; the paused run shows the SHA. Without a reviewer the job does not wait, so this setting is a release prerequisite.
- **Identity = what is served.** The public URL is `https://<owner>.github.io/<repo>/`; the optional repository variable `YALLA_PAGES_URL` overrides it, for example for a custom domain. Every deployed site carries `release.json` with:
  - repository, source SHA, run id and attempt;
  - the previous served release;
  - the full file list (path → sha256) and digest;
  - the worker policy that made its rollback pair.
- **Release prerequisites (`tools/release/prepare.sh`, build job).** Any failure blocks the release:
  - **Stale guard:** the tested SHA must still be the head of `main`.
  - **Previous release = the served one:**
    - **Release record served:** every file it lists is downloaded from the public site and checked; any difference blocks.
    - **No record served (the current legacy site, first release under this flow):** every file on the `gh-pages` branch must match the served bytes, otherwise blocked ("branch tip is not what is served").
    - **Nothing served and no branch:** only with the bootstrap policy.
    - **Network, auth or HTTP errors:** block.
  - **Rollback pair:** the previous served app plus the current worker policy (`tools/make_rollback.mjs`; no hidden files, no `.git`, no old record). The old files are byte-identical apart from `sw.js`, and the `-rb-` worker of the same major version is made from the current policy, whose hash is recorded.
  - **Second pass (sprint 7):** after the pair is built, the whole previous served file list is downloaded again and must be unchanged byte for byte, together with the served record. A change during preparation blocks.
  - **Already live:** the run publishes nothing only when all of these hold:
    - the served record names this repository and this SHA, and is not a rollback;
    - its verified served files are exactly this build.

    The same SHA with different content, or a record naming another repository, blocks the release as an ambiguous or wrong identity.
- **Artifact.** `site`, `rollback-site` and the manifest are uploaded as `release-<sha>-<attempt>` with `include-hidden-files: true` and `if-no-files-found: error`.
- **Deploy job.** In order:
  1. Re-check that `main` has not moved since approval.
  2. Download this run's own artifact and verify it: repository, source, run and attempt must match exactly, and the site and pair must match their digests and file list.
  3. Re-check, byte for byte, that the previous release is still the one served: the full recorded previous file list plus the served record (repository, source, run, attempt, digest). A legacy site must still have no record.
  4. Package exactly the verified `rel/site` as the attempt-scoped Pages artifact `github-pages-<attempt>` (sprint 8).
  5. Re-check once more that `main` has not moved, right before `deploy-pages`, which then deploys that same named artifact.
  6. Read the public site back from the deployment URL. Every file and `release.json` must match, with retries for up to about 10 minutes; otherwise the release fails.
- **Records re-read (sprint 8).** Every check that binds a served release record reads it at the start and again after its last file, and requires the same bytes; a legacy site must return 404 at both ends. This covers the second pass of `prepare.sh`, `still-previous`, rollback verification and the read-back. A record that changes during a scan is refused. An "already live" no-op is confirmed by a second full pass before it is reported.
- **Deterministic retry.** Rerunning repeats every check. A served release is a no-op, and an older SHA is refused as stale.
- **Recovering a failed deploy: re-run *all* jobs, or start a fresh run (manual dispatch on `main`).** GitHub's "Re-run failed jobs" on `deploy` reuses the earlier build's outputs while the attempt number goes up. The deploy then looks for `release-<sha>-<new attempt>`, finds no such artifact and stops before deploying. That fail-closed result is intended; the run/attempt binding is not weakened. A full re-run rebuilds, re-verifies the served site and uploads both artifacts for the new attempt. The Pages tar is named per attempt and selected by that name in `deploy-pages`, so a full re-run never meets an earlier attempt's tar; rehearse both a full re-run and a fresh dispatch on the throw-away site (§5).
- **Bootstrap policy (new site only).** The repository variable `YALLA_BOOTSTRAP_POLICY=approved-first-release` is accepted only when nothing is served and no `gh-pages` branch exists. The owner removes it after that first release. Yalla already has a live site, so it must stay unset: a served site with no record and no branch is always blocked.

`tests/release_gate_check.py` checks all of this without running a workflow:
- **Workflow rules:** it evaluates the build and deploy conditions for every ref/result combination and rejects 30 Pages and 8 rollback mutations.
- **Throw-away runs:** it runs `prepare.sh` and `verify.mjs` against throw-away git repositories and a loopback web server that plays the public site. Cases:
  - a branch tip that is not what is served;
  - served records;
  - read-back after a real deploy, and after a branch-only write;
  - already-live, including changed bytes;
  - artifact identity and lossy or hidden-file artifacts;
  - still-previous;
  - bootstrap;
  - transport, auth and fetch errors;
  - stale runs and invalid pairs;
  - the full rollback contract, including recorded-policy compatibility.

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
- **App, recorded pair (preferred):** Actions → *Roll back the web app (owner approved)* → Run workflow on `main` with `source_sha`, `run_id` and `run_attempt` of the served release. The workflow is manual only and waits for the owner's approval in `production`. It deploys nothing unless `verify.mjs rollback` confirms all of these:
  - the downloaded artifact's manifest names exactly this repository, source, run and attempt;
  - its site and pair match their digests and file list;
  - the **served** `release.json` is that very release (same repository, source, run, attempt and site digest) and not already a rollback;
  - every served file equals the recorded site;
  - the pair is a valid `-rb-` pair under the worker policy **recorded** for it, so a later change on `main` does not invalidate it.

  It then deploys exactly `rel/rollback-site`, with a `release.json` marking `rollback_of` and the rollback's full file list, and reads every file back from the public site.
- **App, source-revert path:** use this when there is no recorded pair (a bootstrap release, an expired 90-day artifact, or a refused verification). Run `git revert <release>` on a branch, review it, and merge it to `main`. The normal gate then runs: both suites, owner approval, a fresh pair and a fresh manifest. Never republish an old `sw.js` (`docs/ROLLBACK.md`).
- **Database:** keep the schema. The chat migrations are additive and the older functions are unchanged. Do **not** run `20261221_01_chat_client_ids.down.sql` as an app rollback; it refuses unless explicitly confirmed, and archives references first.

## 4. iOS / Android (separate approval)
- On physical devices, check: install and update, offline routes, camera QR, share sheet and clipboard, chat across sessions, SOS controls, screen readers, large text, RTL, and reduced motion.
- Confirm signing, artifact versions and store approval separately.

## 5. Rollback rehearsal (before the first gated release; owner approval; no live site touched)
Rehearse in a **fork or a throw-away repository** with Pages source = GitHub Actions and its own `production` environment, never on `tamerrrabee-sketch/yalla-app`:
1. Set a required reviewer on `production`. Set `YALLA_BOOTSTRAP_POLICY=approved-first-release` once, push release A, approve it, check the read-back step passed, then unset the variable.
2. Push release B and approve it. Check:
   - the artifact `release-<B>-1` was uploaded;
   - `previous.mode=served-manifest` names A's source, run and attempt;
   - the public `release.json` names B and the read-back passed.
3. Re-run B's build job: it must say "already live" and deploy nothing.
4. Push C, then re-run B: it must be refused as stale. Reject C's approval.
5. Run *Roll back the web app* with B's SHA, run id and attempt, and approve.
   - The public site must serve A's entry bundle with a `yalla-vNN-rb-…` worker and `rollback_of=B`.
   - An open tab on B must keep working offline, then update.
6. Run the rollback again: it must be refused (the live site is already a rollback).
7. Recover by source revert through the normal gate. The new manifest must name the served rollback as its previous release.
8. Record run ids, SHAs, worker versions and screenshots. Delete the fork's Pages site afterwards.
