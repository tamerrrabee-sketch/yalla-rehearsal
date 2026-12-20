#!/usr/bin/env bash
# Sprint 6 release prerequisite (build job of pages.yml): run after the site is built in ./site, before anything is
# uploaded. Every failure blocks the release (non-zero exit); nothing is silently skipped.
#   1 stale guard: the tested commit must still be the head of origin/main
#   2 previous release = what is SERVED at PAGES_URL, never just a branch tip:
#       - served release.json (schema 2): every file it lists is downloaded from the site and checked -> previous tree;
#         if it is this very commit (not a rollback) the run is an "already live" no-op
#       - no served release.json (legacy branch-served site): the gh-pages branch is fetched and EVERY file it would
#         serve must match the served bytes, otherwise blocked (branch tip is not what is served)
#       - nothing served and no gh-pages branch: only with the owner-approved bootstrap policy
#         (repository variable YALLA_BOOTSTRAP_POLICY=approved-first-release); anything else blocks
#       - transport/auth/HTTP errors, mismatches, unreadable records: blocked
#   3 rollback pair: previous served app + current worker policy (tools/make_rollback.mjs); errors block
#   4 verify both trees and the pair, write release-manifest.json (identities, file lists, digests, worker policy)
#   5 (sprint 7) download the whole previous served file list again: unchanged byte for byte, or blocked
#   'already live' only for the right repository with served files exactly equal to this build; otherwise blocked
# Env: GITHUB_SHA, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_REPOSITORY, PAGES_URL, YALLA_BOOTSTRAP_POLICY, GITHUB_OUTPUT
# Local test: tests/release_gate_check.py runs this against throw-away git repositories and a loopback web server.
set -euo pipefail
SITE=${SITE:-site}; OUT=${OUT:-rollback-site}; WORK=${WORK:-$(mktemp -d)}; PREV=$WORK/prev
fail() { echo "RELEASE BLOCKED: $*" >&2; exit 1; }
out() { echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }
V() { node tools/release/verify.mjs "$@"; }
[[ -n ${GITHUB_SHA:-} ]] || fail "GITHUB_SHA not set"
if [[ -z ${PAGES_URL:-} ]]; then o=${GITHUB_REPOSITORY%%/*}; r=${GITHUB_REPOSITORY#*/}; PAGES_URL="https://${o}.github.io/${r}/"; fi
[[ -f "$SITE/index.html" && -f "$SITE/sw.js" ]] || fail "built site missing ($SITE)"
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]] || fail "checkout is not the tested commit"

git fetch --no-tags --quiet origin +refs/heads/main:refs/remotes/origin/main || fail "could not read origin/main"
head=$(git rev-parse refs/remotes/origin/main)
[[ "$head" == "$GITHUB_SHA" ]] || fail "stale run: tested $GITHUB_SHA but main is now $head"

set +e; V fetch-served --url "$PAGES_URL" --out "$PREV" --identity "$WORK/prev-identity.json"; rc=$?; set -e
case $rc in
  0) mode=paired
     # sprint 7: a no-op only for the right repository AND served files exactly equal to this build
     set +e; V already-live --identity "$WORK/prev-identity.json" --site "$SITE" --repo "${GITHUB_REPOSITORY:-local}" --source "$GITHUB_SHA"; al=$?; set -e
     case $al in
       0) # sprint 8: confirm once more (every file and the same record, start and end) before calling it a no-op
          V check-served --url "$PAGES_URL" --dir "$PREV" --identity yes || fail "the served release changed while it was being confirmed as already live"
          V already-live --identity "$WORK/prev-identity.json" --site "$SITE" --repo "${GITHUB_REPOSITORY:-local}" --source "$GITHUB_SHA" > /dev/null || fail "already-live confirmation failed"
          echo "already live: $GITHUB_SHA is served at $PAGES_URL with exactly this build's files (confirmed twice); nothing to publish"; out publish=false; exit 0 ;;
       5) ;;
       *) fail "the served release record cannot be the previous release of this build (wrong repository or ambiguous identity)" ;;
     esac ;;
  4) set +e; git ls-remote --exit-code --heads origin gh-pages > /dev/null 2> "$WORK/ls-remote.err"; lr=$?; set -e
     case $lr in
       0) git fetch --no-tags --quiet --depth=1 origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages || fail "the legacy gh-pages branch exists but could not be fetched"
          gp=$(git rev-parse refs/remotes/origin/gh-pages); mkdir -p "$PREV"
          git archive "$gp" | tar -x -C "$PREV" || fail "could not read the gh-pages branch"
          find "$PREV" -name '.*' -prune -exec rm -rf {} +; rm -f "$PREV/release.json"
          V check-served --url "$PAGES_URL" --dir "$PREV" || fail "the gh-pages branch tip is not what $PAGES_URL serves; refusing to pair against it"
          node -e 'const fs=require("fs"),c=require("crypto"),h=f=>c.createHash("sha256").update(fs.readFileSync(f)).digest("hex");fs.writeFileSync(process.argv[1],JSON.stringify({mode:"served-legacy-branch",gh_pages_commit:process.argv[2],index_sha256:h(process.argv[3]+"/index.html"),sw_sha256:h(process.argv[3]+"/sw.js"),source_sha:null},null,2))' "$WORK/prev-identity.json" "$gp" "$PREV"
          mode=paired ;;
       2) set +e; V served-root --url "$PAGES_URL"; sr=$?; set -e
          [[ $sr == 4 ]] || fail "$PAGES_URL serves a site with no release record and there is no gh-pages branch: cannot identify the previous release (served-root exit $sr)"
          [[ "${YALLA_BOOTSTRAP_POLICY:-}" == "approved-first-release" ]] || fail "no previous release (nothing served, gh-pages absent) and no owner-approved bootstrap policy (YALLA_BOOTSTRAP_POLICY)"
          mode=bootstrap; rm -rf "$OUT"; mkdir -p "$OUT"
          printf 'First release under the owner-approved bootstrap policy: there is no previous live app to roll back to.\nsource %s run %s/%s\n' "$GITHUB_SHA" "${GITHUB_RUN_ID:-local}" "${GITHUB_RUN_ATTEMPT:-1}" > "$OUT/BOOTSTRAP.txt" ;;
       *) fail "could not query the legacy gh-pages branch (git ls-remote exit $lr): $(tr '\n' ' ' < "$WORK/ls-remote.err")" ;;
     esac ;;
  *) fail "could not read or verify the served release at $PAGES_URL (exit $rc)" ;;
esac

if [[ $mode == paired ]]; then node tools/make_rollback.mjs "$PREV" "$OUT" > /dev/null || fail "the rollback pair could not be built from the previous served release"; fi
args=(manifest --site "$SITE" --rollback "$OUT" --mode "$mode" --out release-manifest.json)
[[ $mode == paired ]] && args+=(--prev "$PREV" --prev-identity "$WORK/prev-identity.json")
V "${args[@]}" || fail "release verification failed"
# sprint 7: second full pass over the served previous release (catches a change while this script ran)
if [[ $mode == paired ]]; then V still-previous --dir . --url "$PAGES_URL" || fail "the served previous release changed during preparation"; fi
cp release-manifest.json "$SITE/release.json"
out publish=true; out mode=$mode
echo "release prepared: $mode against $PAGES_URL"
