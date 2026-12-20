#!/usr/bin/env bash
# Sprint 5 release prerequisite: run by the Pages workflow after the site is built in ./site, before anything is
# uploaded or published. Every failure blocks the release (non-zero exit); nothing is silently skipped.
#   1 stale guard: the tested commit must still be the head of origin/main (no older SHA can publish later)
#   2 previous release: gh-pages present -> fetched (a fetch/auth/transport error FAILS); gh-pages absent -> only with
#     the owner-approved bootstrap policy (repository variable YALLA_BOOTSTRAP_POLICY=approved-first-release);
#     any other ls-remote result FAILS
#   3 already live (rerun after a successful publish): publish=false, deterministic no-op
#   4 rollback pair: previous live app + current worker policy (tools/make_rollback.mjs); errors FAIL
#   5 verify both trees and the pair, write release-manifest.json (identities and digests); errors FAIL
# Env: GITHUB_SHA, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_REPOSITORY, YALLA_BOOTSTRAP_POLICY, GITHUB_OUTPUT (opt.)
# Local test: tests/release_gate_check.py runs this script against throw-away git repositories.
set -euo pipefail
SITE=${SITE:-site}; OUT=${OUT:-rollback-site}; PREV=${PREV:-$(mktemp -d)/prev}
fail() { echo "RELEASE BLOCKED: $*" >&2; exit 1; }
out() { echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; }
[[ -n ${GITHUB_SHA:-} ]] || fail "GITHUB_SHA not set"
[[ -f "$SITE/index.html" && -f "$SITE/sw.js" ]] || fail "built site missing ($SITE)"
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]] || fail "checkout is not the tested commit"

git fetch --no-tags --quiet origin +refs/heads/main:refs/remotes/origin/main || fail "could not read origin/main"
head=$(git rev-parse refs/remotes/origin/main)
[[ "$head" == "$GITHUB_SHA" ]] || fail "stale run: tested $GITHUB_SHA but main is now $head"

set +e; git ls-remote --exit-code --heads origin gh-pages > /dev/null 2> ls-remote.err; rc=$?; set -e
case $rc in
  0) git fetch --no-tags --quiet --depth=1 origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages || fail "the previous release exists but could not be fetched"
     prev_commit=$(git rev-parse refs/remotes/origin/gh-pages)
     rm -rf "$PREV"; mkdir -p "$(dirname "$PREV")"
     git worktree add --detach --quiet "$PREV" "$prev_commit" || fail "could not check out the previous release"
     mode=paired ;;
  2) [[ "${YALLA_BOOTSTRAP_POLICY:-}" == "approved-first-release" ]] || fail "no previous release (gh-pages absent) and no owner-approved bootstrap policy (YALLA_BOOTSTRAP_POLICY)"
     mode=bootstrap; prev_commit=none
     rm -rf "$OUT"; mkdir -p "$OUT"
     printf 'First release under the owner-approved bootstrap policy: there is no previous live app to roll back to.\nsource %s run %s/%s\n' "$GITHUB_SHA" "${GITHUB_RUN_ID:-local}" "${GITHUB_RUN_ATTEMPT:-1}" > "$OUT/BOOTSTRAP.txt" ;;
  *) fail "could not query the previous release (git ls-remote exit $rc): $(tr '\n' ' ' < ls-remote.err)" ;;
esac

if [[ $mode == paired && -f "$PREV/release.json" ]] && node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.exit(m.source_sha===process.argv[2]&&!m.rollback_of?0:1)' "$PREV/release.json" "$GITHUB_SHA"; then
  echo "already live: $GITHUB_SHA is the current release; nothing to publish"; out publish=false; exit 0
fi

if [[ $mode == paired ]]; then node tools/make_rollback.mjs "$PREV" "$OUT" > /dev/null || fail "the rollback pair could not be built from the previous release"; fi
node tools/release/verify.mjs manifest --site "$SITE" --rollback "$OUT" --mode "$mode" --prev "${PREV}" --prev-commit "$prev_commit" --out release-manifest.json || fail "release verification failed"
cp release-manifest.json "$SITE/release.json"
out publish=true; out mode=$mode
echo "release prepared: $mode, previous gh-pages $prev_commit"
