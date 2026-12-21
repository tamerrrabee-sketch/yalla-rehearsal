#!/usr/bin/env bash
# Diagnostic glue (not part of the candidate): runs every check of .github/workflows/test.yml job vite in its order,
# plus the cheap build-output checks from pages.yml (on the unmodified build), the Ask Yalla offline controls, an
# accessibility sweep and two blank-config builds with a full SHA-256 inventory. The load-script job and db-tests.yml
# run as separate jobs (load_mock.sh, sql_check.sh) so their ports never meet. Each check is run even when an
# earlier independent one failed; dependents of a failed prerequisite are marked blocked. Exit 1 on any failure, block,
# timeout or missing result.
#   env: DIAG_SRC (checkout of the candidate, full history), DIAG_OUT (evidence dir), DIAG_GLUE (this dir),
#        DIAG_EXPECT_SHA (candidate commit that DIAG_SRC must be at),
#        PG* (local PostgreSQL 16 for supabase/tests/run_local.sh)
set -u
# Inputs use DIAG_* names: generic names such as OUT/SRC are read by tools/release/prepare.sh (it rm -rf "$OUT").
SRC=$(cd "${DIAG_SRC:?}" && pwd); mkdir -p "${DIAG_OUT:?}"; OUT=$(cd "$DIAG_OUT" && pwd); GLUE=$(cd "${DIAG_GLUE:-$(dirname "$0")}" && pwd); EXPECT_SHA=${DIAG_EXPECT_SHA:-}
unset DIAG_SRC DIAG_OUT DIAG_GLUE DIAG_EXPECT_SHA
mkdir -p "$OUT/logs"; M="$OUT/matrix.tsv"; printf 'check\tstatus\texit\tseconds\tlast_line\n' > "$M"
declare -A ST
step() {   # step <name> <needs (comma list or ->none)> <timeout s> <command...>
  local name=$1 needs=$2 to=$3; shift 3
  if [ "$needs" != "-" ]; then
    IFS=, read -ra deps <<<"$needs"
    for d in "${deps[@]}"; do
      if [ "${ST[$d]:-missing}" != pass ]; then ST[$name]=blocked
        printf '%s\tblocked\t-\t0\tprerequisite %s is %s\n' "$name" "$d" "${ST[$d]:-missing}" >> "$M"; echo "[blocked] $name (needs $d)"; return; fi
    done
  fi
  local t0=$(date +%s); (cd "$SRC" && timeout "$to" "$@") > "$OUT/logs/$name.log" 2>&1; local rc=$?
  local dt=$(( $(date +%s) - t0 )) st=pass; [ $rc -eq 0 ] || st=fail; [ $rc -eq 124 ] && st=timeout
  ST[$name]=$st
  local last; last=$(grep -v '^\s*$' "$OUT/logs/$name.log" | tail -1 | tr '\t' ' ' | cut -c1-220)
  printf '%s\t%s\t%s\t%s\t%s\n' "$name" "$st" "$rc" "$dt" "$last" >> "$M"; echo "[$st] $name (${dt}s)"
}
inventory() {   # inventory <dist dir> <out file>: sha256 of every file, sorted by path; prints the digest
  (cd "$1" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$2"; sha256sum "$2" | cut -d' ' -f1
}

# 0. provenance: the tests must run on the proposed source SHA (not a floating ref or the wrapper SHA)
HEAD_SHA=$(git -C "$SRC" rev-parse HEAD)
{ echo "src_head=$HEAD_SHA"; echo "src_tree=$(git -C "$SRC" rev-parse HEAD^{tree})"; echo "expect_sha=${EXPECT_SHA:-unset}"
  echo "config_js=$(git -C "$SRC" show HEAD:config.js | head -1)"
  echo "node=$(node -v) npm=$(npm -v) python=$(python3 -V 2>&1) k6=$(k6 version 2>/dev/null | head -1)"
  echo "playwright=$(python3 -c 'import importlib.metadata as m;print(m.version("playwright"))' 2>/dev/null)"
  echo "psql=$(psql --version 2>/dev/null)"; echo "runner=$(uname -srm) ${ImageOS:-local} ${ImageVersion:-}"; } > "$OUT/provenance.txt"
if [ -n "${EXPECT_SHA:-}" ] && [ "$HEAD_SHA" != "$EXPECT_SHA" ]; then echo "SRC is at $HEAD_SHA, expected $EXPECT_SHA" | tee -a "$OUT/provenance.txt"; ST[provenance]=fail
else ST[provenance]=pass; fi
printf 'provenance\t%s\t-\t0\tsrc=%s\n' "${ST[provenance]}" "$HEAD_SHA" >> "$M"

# 1. test.yml job vite (same order)
step npm_ci provenance 900 bash -c 'cd web && npm ci'
step unit npm_ci 900 bash -c 'cd web && npm test'
step typecheck_build npm_ci 900 bash -c 'cd web && npm run build'
# pages.yml "Check the build output" on the build exactly as produced (before the served test config is blanked)
step pages_build_output typecheck_build 60 bash -c 'for f in index.html admin.html provider.html config.js manifest.webmanifest sw.js js/cloud.js css/portal8.css lang icons photos; do test -e "web/dist/$f" || { echo "missing in build: $f"; exit 1; }; done; grep -q "const VERSION = '"'"'yalla-v" web/dist/sw.js && grep -Eq "index-[A-Za-z0-9_-]+\.js" web/dist/sw.js && echo "build output OK (required files incl. config.js as built, worker marker, precached bundle)"'
SPID=
if [ "${ST[typecheck_build]}" = pass ]; then
  cp "$SRC/web/dist/config.js" "$OUT/config.js.as-built"
  printf 'window.YALLA_CONFIG={};\n' > "$SRC/web/dist/config.js"
  BUILD1=$(inventory "$SRC/web/dist" "$OUT/build1-inventory.txt"); echo "build1_digest=$BUILD1" >> "$OUT/provenance.txt"
  echo "worker_version=$(grep -o "const VERSION = 'yalla-v[^']*'" "$SRC/web/dist/sw.js") worker_sha256=$(sha256sum "$SRC/web/dist/sw.js" | cut -d' ' -f1)" >> "$OUT/provenance.txt"
  (cd "$SRC/web/dist" && exec python3 -m http.server 8765 --bind 127.0.0.1 > /dev/null 2>&1) & SPID=$!
  trap '[ -n "$SPID" ] && kill $SPID 2>/dev/null' EXIT
  for _ in $(seq 1 50); do curl -sf -o /dev/null http://127.0.0.1:8765/ && break; sleep 0.1; done
  curl -sf -o /dev/null http://127.0.0.1:8765/ && ST[server]=pass || ST[server]=fail
else ST[server]=blocked; fi
printf 'server\t%s\t-\t0\tblank config served on 127.0.0.1:8765 (pid %s, owned by this job)\n' "${ST[server]}" "${SPID:-none}" >> "$M"
B=typecheck_build,server
step smoke $B 1500 python3 tests/smoke.py
step golden $B 1500 python3 tests/golden/snapshot.py check
for t in lazy_check journey_check provider_check admin_check phase10_check phase11_check phase12_check phase13_check phase14_check phase15_check phase16_check premium8_check premium8b_check tools9_check repair_h1_check repair_h7_check repair_h7_share_check repair_h8a_check repair_h8b_check repair_h6_startup_check release_gate_check repair_h3_check repair_h3_locale_check repair_h2_check repair_h4_check repair_h5_check repair_h6_check; do
  step "$t" $B 1500 python3 "tests/$t.py"
done
step h6_sw_sim typecheck_build 900 node tests/repair_h6_sw_sim.mjs
step h6_real typecheck_build 1800 bash tests/repair_h6_real.sh
for t in repair_reflow_check repair_history_check repair_labels_check repair_langpack_check repair_tools_check; do
  step "$t" $B 1500 python3 "tests/$t.py"
done
# accessibility sweep (tests/ui_check.py axe; not in test.yml, kept as an extra required check)
step ui_axe $B 1500 python3 tests/ui_check.py axe
# Ask Yalla offline controls (prove the H8A gates pass and fail when they should) on this build
step h8a_controls $B 900 python3 "$GLUE/h8a_controls.py" tests/repair_h8a_check.py http://localhost:8765/ candidate "$OUT/h8a-controls-candidate.json"

# 4. second blank-config build: same inventory expected
if [ "${ST[typecheck_build]}" = pass ]; then
  step rebuild typecheck_build 900 bash -c 'cd web && npm run build'
  if [ "${ST[rebuild]}" = pass ]; then
    printf 'window.YALLA_CONFIG={};\n' > "$SRC/web/dist/config.js"
    BUILD2=$(inventory "$SRC/web/dist" "$OUT/build2-inventory.txt"); echo "build2_digest=$BUILD2" >> "$OUT/provenance.txt"
    if [ "$BUILD1" = "$BUILD2" ]; then ST[reproducible]=pass; else ST[reproducible]=fail; diff "$OUT/build1-inventory.txt" "$OUT/build2-inventory.txt" > "$OUT/build-diff.txt"; fi
    printf 'reproducible_build\t%s\t-\t0\tbuild1=%s build2=%s\n' "${ST[reproducible]}" "$BUILD1" "$BUILD2" >> "$M"
  fi
fi
[ -n "$SPID" ] && kill $SPID 2>/dev/null; SPID=

# 5. verdict
EXPECTED=$(grep -c . <<'EOF'
provenance
npm_ci
unit
typecheck_build
server
pages_build_output
smoke
golden
lazy_check
journey_check
provider_check
admin_check
phase10_check
phase11_check
phase12_check
phase13_check
phase14_check
phase15_check
phase16_check
premium8_check
premium8b_check
tools9_check
repair_h1_check
repair_h7_check
repair_h7_share_check
repair_h8a_check
repair_h8b_check
repair_h6_startup_check
release_gate_check
repair_h3_check
repair_h3_locale_check
repair_h2_check
repair_h4_check
repair_h5_check
repair_h6_check
h6_sw_sim
h6_real
repair_reflow_check
repair_history_check
repair_labels_check
repair_langpack_check
repair_tools_check
ui_axe
h8a_controls
rebuild
reproducible_build
EOF
)
ROWS=$(( $(wc -l < "$M") - 1 )); BAD=$(awk -F'\t' 'NR>1 && $2!="pass"' "$M" | wc -l)
python3 - "$OUT" <<'PY'
import json, sys
out = sys.argv[1]; c = json.load(open(f'{out}/h8a-controls-candidate.json')) if __import__('os').path.exists(f'{out}/h8a-controls-candidate.json') else None
if c:
    s = c['settled_submissions']
    ok = (not s['fails'] and s['submission_attempts'] == 0 and not s.get('window_attempts')
          and all(c[k].get('caught') is True for k in ('control_missing_redraw', 'control_delayed_request', 'control_static_path_marker', 'control_e2e_stop'))
          and c['control_marker_request']['zero_gate_caught'] is True and c['control_marker_request']['privacy_caught'] is True
          and not any(c[k].get('known_old_image_attempts') for k in c if isinstance(c[k], dict)))
    print('h8a controls expectations', 'met' if ok else 'NOT met'); open(f'{out}/h8a-controls-verdict.txt', 'w').write('met\n' if ok else 'NOT met\n')
    sys.exit(0 if ok else 1)
else:
    print('h8a controls output missing'); sys.exit(1)
PY
CTL=$?
echo "rows=$ROWS expected=$EXPECTED not_pass=$BAD controls_rc=$CTL" | tee "$OUT/verdict.txt"
[ "$ROWS" -eq "$EXPECTED" ] && [ "$BAD" -eq 0 ] && [ "$CTL" -eq 0 ] && { echo "OVERALL PASS" | tee -a "$OUT/verdict.txt"; exit 0; }
echo "OVERALL FAIL" | tee -a "$OUT/verdict.txt"; exit 1
