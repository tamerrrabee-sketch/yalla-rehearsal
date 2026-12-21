#!/usr/bin/env bash
# Diagnostic glue (not part of the candidate): the targeted H8A proof. Serves the two blank-config builds on servers this
# script owns (stopped by PID), runs the required runs, then lets verify_proof.py decide on exact outcomes.
#   env: DIAG_BASE_DIR / DIAG_CAND_DIR (checkouts, already built into web/dist), DIAG_GLUE (this dir), DIAG_OUT (evidence dir)
set -u
BASE_DIR=$(cd "${DIAG_BASE_DIR:?}" && pwd); CAND_DIR=$(cd "${DIAG_CAND_DIR:?}" && pwd); GLUE=$(cd "${DIAG_GLUE:?}" && pwd)
mkdir -p "${DIAG_OUT:?}"; EV=$(cd "$DIAG_OUT" && pwd); unset DIAG_BASE_DIR DIAG_CAND_DIR DIAG_GLUE DIAG_OUT
for d in "$BASE_DIR" "$CAND_DIR"; do printf 'window.YALLA_CONFIG={};\n' > "$d/web/dist/config.js"; done
(cd "$BASE_DIR/web/dist" && exec python3 -m http.server 8766 --bind 127.0.0.1 > /dev/null 2>&1) & PB=$!
(cd "$CAND_DIR/web/dist" && exec python3 -m http.server 8765 --bind 127.0.0.1 > /dev/null 2>&1) & PC=$!
trap 'kill $PB $PC 2>/dev/null' EXIT
for p in 8765 8766; do for _ in $(seq 1 50); do curl -sf -o /dev/null "http://127.0.0.1:$p/" && break; sleep 0.1; done; done
{ echo "baseline=$(git -C "$BASE_DIR" rev-parse HEAD) candidate=$(git -C "$CAND_DIR" rev-parse HEAD)"; node -v; python3 -V
  python3 -c 'import importlib.metadata as m;print("playwright", m.version("playwright"))'; echo "${ImageOS:-local} ${ImageVersion:-}"; } > "$EV/versions.txt"
R="$EV/results.tsv"; printf 'run\texit\n' > "$R"
run() { local n=$1 dir=$2; shift 2; (cd "$dir" && "$@") > "$EV/$n.log" 2>&1; printf '%s\t%s\n' "$n" "$?" >> "$R"; echo "== $n: exit $(tail -1 "$R" | cut -f2)"; tail -3 "$EV/$n.log" | cut -c1-240; }
run baseline-test-on-baseline-build   "$BASE_DIR" env BASE=http://localhost:8766/ python3 tests/repair_h8a_check.py
run candidate-test-on-candidate-build "$CAND_DIR" env BASE=http://localhost:8765/ python3 tests/repair_h8a_check.py
run candidate-test-on-baseline-build  "$CAND_DIR" env BASE=http://localhost:8766/ python3 tests/repair_h8a_check.py
run controls-candidate "$CAND_DIR" python3 "$GLUE/h8a_controls.py" tests/repair_h8a_check.py http://localhost:8765/ candidate "$EV/controls-candidate.json"
run controls-baseline  "$CAND_DIR" python3 "$GLUE/h8a_controls.py" tests/repair_h8a_check.py http://localhost:8766/ baseline "$EV/controls-baseline.json"
run trace-baseline  "$CAND_DIR" env BASE=http://localhost:8766/ python3 "$GLUE/h8a_offline_probe.py" "$EV/trace-baseline"
run trace-candidate "$CAND_DIR" env BASE=http://localhost:8765/ python3 "$GLUE/h8a_offline_probe.py" "$EV/trace-candidate"
python3 "$GLUE/verify_proof.py" "$EV"
