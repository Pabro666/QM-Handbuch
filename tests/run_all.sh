#!/bin/bash
# Alle Testdateien gleichzeitig, jede mit eigenem Testserver auf eigenem Port (QMPORT).
# Aufruf:  bash tests/run_all.sh            oder nur einzelne:  bash tests/run_all.sh test_stufe5
cd "$(dirname "$0")" || exit 1
export CHROME="${CHROME:-/opt/pw-browsers/chromium}"; out=$(mktemp -d); list=("$@"); [ ${#list[@]} -eq 0 ] && list=(test_qm test_stufe2 test_stufe3 test_stufe4 test_stufe5 test_stufe6 test_stufe7 test_stufe8 test_stufe9)
port=8770
for t in "${list[@]}"; do
  port=$((port+1))
  ( export QMPORT=$port; python3 testserver.py >/dev/null 2>&1 & s=$!; sleep 1; timeout 500 python3 "$t.py"; kill $s ) > "$out/$t.log" 2>&1 &
done; wait; rc=0
for t in "${list[@]}"; do
  printf '%-12s %4s OK  ' "$t" "$(grep -c '^  OK' "$out/$t.log")"; tail -1 "$out/$t.log" | cut -c1-200
  grep -n 'FEHLER \|Traceback\|Error:' "$out/$t.log" | cut -c1-400; grep -q 'alles OK' "$out/$t.log" || rc=1
done; echo "Protokolle: $out"; exit $rc
