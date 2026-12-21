#!/usr/bin/env bash
# Diagnostic glue (not part of the candidate): serve the blank-config build on localhost (a server this script owns and
# always stops), run both reflow cases and the unchanged 180-case matrix, validate the evidence, and exit non-zero if
# ANY of them failed. Exit codes are taken directly from each command (no pipe can hide them).
#   usage: run_reflow_diag.sh <candidate checkout> <glue dir> <evidence dir>
set -u
PORT=${DIAG_PORT:-8765}; SRC=$(cd "$1" && pwd); GLUE=$(cd "$2" && pwd); mkdir -p "$3"; EV=$(cd "$3" && pwd); mkdir -p "$EV/cases"
(cd "$SRC/web/dist" && exec python3 -m http.server $PORT --bind 127.0.0.1 > /dev/null 2>&1) & SPID=$!
trap 'kill "$SPID" 2>/dev/null; wait "$SPID" 2>/dev/null' EXIT
for _ in $(seq 1 50); do curl -sf -o /dev/null http://127.0.0.1:$PORT/ && break; sleep 0.1; done
R="$EV/results.tsv"; printf 'check\texit\n' > "$R"
run() { local name=$1; shift; "$@" > "$EV/$name.log" 2>&1; local rc=$?; printf '%s\t%s\n' "$name" "$rc" >> "$R"; echo "== $name: exit $rc"; tail -4 "$EV/$name.log"; return 0; }
run case-de python3 "$GLUE/reflow_cases.py" http://localhost:$PORT/ de "$EV/cases" 2
run case-ru python3 "$GLUE/reflow_cases.py" http://localhost:$PORT/ ru "$EV/cases" 2
run reflow-matrix bash -c "cd '$SRC' && BASE=http://localhost:$PORT/ python3 tests/repair_reflow_check.py"
run evidence python3 "$GLUE/verify_reflow.py" "$EV"
cat "$R"
bad=$(awk -F'\t' 'NR>1 && $2!="0"' "$R" | wc -l); rows=$(( $(wc -l < "$R") - 1 ))
if [ "$rows" -eq 4 ] && [ "$bad" -eq 0 ]; then echo "REFLOW DIAGNOSTIC GREEN"; exit 0; fi
echo "REFLOW DIAGNOSTIC RED ($bad of $rows checks failed)"; exit 1
