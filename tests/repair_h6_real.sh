#!/usr/bin/env bash
# Retest H6: builds the real legacy releases (v83 = 4001202, frozen a8b1dfb) and their rollback builds, then runs the
# real-worker upgrade/rollback test against the current build in web/dist. Needs the git history of those commits.
set -euo pipefail
cd "$(dirname "$0")/.."
W=$(mktemp -d)
trap 'git worktree remove --force "$W/v83" 2>/dev/null || true; git worktree remove --force "$W/a8b" 2>/dev/null || true; rm -rf "$W"' EXIT
for pair in "v83:4001202" "a8b:a8b1dfb"; do n=${pair%%:*}; c=${pair#*:}
  git worktree add -f "$W/$n" "$c" >/dev/null
  ln -s "$PWD/web/node_modules" "$W/$n/web/node_modules"
  (cd "$W/$n/web" && npx vite build >/dev/null)
  node tools/make_rollback.mjs "$W/$n/web/dist" "$W/rb-$n"
done
V83_DIST="$W/v83/web/dist" A8B_DIST="$W/a8b/web/dist" RB_V83_DIST="$W/rb-v83" RB_A8B_DIST="$W/rb-a8b" HEAD_DIST="$PWD/web/dist" python3 tests/repair_h6_real_check.py
