#!/usr/bin/env bash
# Diagnostic glue: every required evidence file must exist and be non-empty, or this step (and its job) is red.
#   usage: check_files.sh <dir> <relative path>...
d=$1; shift; miss=0
for f in "$@"; do if [ -s "$d/$f" ]; then echo "ok      $f"; else echo "MISSING $f"; miss=1; fi; done
[ $miss -eq 0 ] && echo "all ${#} required evidence files present" || { echo "required evidence missing"; exit 1; }
