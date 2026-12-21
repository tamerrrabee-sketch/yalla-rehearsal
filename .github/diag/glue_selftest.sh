#!/usr/bin/env bash
# Diagnostic glue self-test: the evidence checks must turn red when they should (no browser or database needed).
set -u
G=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); bad=0
expect() { local want=$1 name=$2; shift 2; "$@" > "$T/out" 2>&1; local rc=$?
  if { [ "$want" = pass ] && [ $rc -eq 0 ]; } || { [ "$want" = fail ] && [ $rc -ne 0 ]; }; then echo "PASS $name (exit $rc)"; else echo "FAIL $name (exit $rc)"; cat "$T/out"; bad=1; fi; }
fake() { printf '#!/bin/bash\nfor i in $(seq 1 %s); do echo "TESTS PASSED ($i)"; done\nexit %s\n' "$1" "$2" > "$T/fake_$1_$2.sh"; echo "$T/fake_$1_$2.sh"; }
expect pass 'sql: 57 markers, exit 0'               bash "$G/sql_check.sh" 57 "$T/a.log" -- bash "$(fake 57 0)"
expect fail 'sql: 57 markers, exit 19 (SQL-exit control)' bash "$G/sql_check.sh" 57 "$T/b.log" -- bash "$(fake 57 19)"
expect fail 'sql: 56 markers, exit 0'               bash "$G/sql_check.sh" 57 "$T/c.log" -- bash "$(fake 56 0)"
expect fail 'sql: 58 markers, exit 0'               bash "$G/sql_check.sh" 57 "$T/d.log" -- bash "$(fake 58 0)"
expect pass 'proof verifier rejects wrong or incomplete evidence (wrong-failure controls)' python3 "$G/verify_proof.py" --selftest
mkdir -p "$T/ev"; echo x > "$T/ev/a.txt"; : > "$T/ev/empty.txt"
expect pass 'evidence check: required file present'   bash "$G/check_files.sh" "$T/ev" a.txt
expect fail 'evidence check: required file missing'   bash "$G/check_files.sh" "$T/ev" a.txt missing.txt
expect fail 'evidence check: required file empty'     bash "$G/check_files.sh" "$T/ev" empty.txt
cat "$T/out" 2>/dev/null | tail -12
[ $bad -eq 0 ] && echo "GLUE SELFTEST OK" || { echo "GLUE SELFTEST FAILED"; exit 1; }
