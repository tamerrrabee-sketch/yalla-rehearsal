#!/usr/bin/env bash
# Diagnostic glue: run the SQL lane and require BOTH a zero exit status AND exactly the expected number of
# "TESTS PASSED" markers. Marker counting can never override a failing exit.
#   usage: sql_check.sh <expected markers> <log file> -- <command...>
set -uo pipefail
want=$1; log=$2; shift 3
"$@" 2>&1 | tee "$log"; rc=${PIPESTATUS[0]}
n=$(grep -c 'TESTS PASSED' "$log" || true)
echo "sql_check: exit=$rc markers=$n expected=$want"
[ "$rc" -eq 0 ] && [ "$n" -eq "$want" ]
