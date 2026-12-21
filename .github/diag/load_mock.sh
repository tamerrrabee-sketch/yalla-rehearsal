#!/usr/bin/env bash
# Diagnostic glue: test.yml job load-script (mock only) in its own job; exit status of dry_run.sh is preserved.
#   usage: load_mock.sh <log file>   (run from the candidate checkout)
set -uo pipefail
bash tests/load/dry_run.sh 2>&1 | tee "$1"; rc=${PIPESTATUS[0]}
echo "load_mock: exit=$rc"; exit "$rc"
