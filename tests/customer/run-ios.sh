#!/usr/bin/env bash
# The customers' app on iPhone simulators (GitHub Mac), against the test server on the same machine.
# Usage: run-ios.sh <path to the .app> "<simulator name>" [more names]
set -u
APP_PATH="$1"; shift
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; HERE="$ROOT/tests/customer"
OUT_ALL="${OUT:-$ROOT/out}"; mkdir -p "$OUT_ALL"
export PATH="$PATH:$HOME/.maestro/bin"; export MAESTRO_CLI_NO_ANALYTICS=1; export MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
. "$(cd "$(dirname "$0")/.." && pwd)/ios-plain-keyboard.sh"
for NAME in "$@"; do
  UDID=$(xcrun simctl list devices available | grep -F "$NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
  [ -z "$UDID" ] && { echo "no simulator called $NAME"; continue; }
  OUT="$OUT_ALL/customer-ios-$(echo "$NAME" | tr ' ()' '---' | tr -s '-')"; mkdir -p "$OUT"; touch "$OUT/.start"
  echo "##### customers' app on $NAME $(date +%T)"
  pkill -f "server/server.js" 2>/dev/null; sleep 1; rm -rf /tmp/pm-test
  ( cd "$ROOT" && DATA_DIR=/tmp/pm-test ADMIN_PASSWORD=test-pass-123 PORT=3111 ROUTES=off TEST_CODES=1 TZ=Asia/Kathmandu LAUNCH_AT=2020-01-01T00:00:00Z nohup node server/server.js > /tmp/server.log 2>&1 & )
  sleep 4
  bash "$HERE/prepare.sh" /tmp/server.log > "$OUT/prepare.txt" 2>&1
  plain_keyboard "$UDID"
  xcrun simctl boot "$UDID" 2>/dev/null; xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1
  xcrun simctl install "$UDID" "$APP_PATH" && echo "app installed"
  # Start Maestro's iPhone helper once before the first check: on a cold simulator it takes longer than the
  # 4-minute limit, and the first check used to fail with "iOS driver not ready in time" and run again
  ( cd "$OUT" && maestro --device "$UDID" hierarchy > "$OUT/warm-up.txt" 2>&1 ) & wp=$!
  ( sleep 600; kill $wp 2>/dev/null ) & ww=$!
  if wait $wp; then echo "Maestro ready $(date +%T)"; else echo "Maestro warm-up did not finish $(date +%T)"; fi; kill $ww 2>/dev/null
  # Test round 7 Dec 2026: the very first launch stayed a white screen for minutes on the Intel Mac, so flow 01 failed
  # waiting for the welcome screen. Open the app once here (and close it) so the flows start on a warm app.
  xcrun simctl launch "$UDID" np.com.pickmecafe.app > /dev/null 2>&1 && sleep 90
  xcrun simctl terminate "$UDID" np.com.pickmecafe.app > /dev/null 2>&1; echo "app warmed up $(date +%T)"
  shot() { xcrun simctl io "$UDID" screenshot "$OUT/$1.png" > /dev/null 2>&1 || true; }
  gather() { find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done; }
  # Which checks run (owner: re-test only what a fix touches). ONLY="02,03" (set by the workflow from a
  # "[only:02,03]" tag in the commit message) runs the flows whose names start with those numbers; else
  # tests/customer/only.txt when it lists checks; else every flow.
  if [ -n "${ONLY:-}" ]; then
    LIST=""; for n in $(echo "$ONLY" | tr ',' ' '); do LIST="$LIST $(cd "$HERE/flows" && ls ${n}-*.yaml 2>/dev/null)"; done
    LIST=$(echo $LIST)
  else
    LIST=$(grep -v '^#' "$HERE/only.txt" 2>/dev/null | xargs)
  fi
  [ -z "$LIST" ] && LIST=$(cd "$HERE/flows" && ls *.yaml)
  echo "checks this time: $LIST"
  # 15 Dec 2026: the server's own Christmas dates turn the look on for every check; only flow 08 checks it
  bash "$HERE/xmas.sh" off >> "$OUT/prepare.txt" 2>&1
  for F in $LIST; do
    case "$F" in 08-*) bash "$HERE/xmas.sh" on >> "$OUT/prepare.txt" 2>&1 ;; 09-*) bash "$HERE/spin-rules.sh" cashback >> "$OUT/prepare.txt" 2>&1 ;; esac
    echo "=== $F $(date +%T)"; ( cd "$OUT" && maestro --device "$UDID" test "$HERE/flows/$F" > "$OUT/log-$F.txt" 2>&1 ) & pid=$!
    ( sleep 900; kill $pid 2>/dev/null ) & w=$!; wait $pid; r=$?; kill $w 2>/dev/null
    echo "    exit $r"; [ $r -ne 0 ] && { shot "FAILED-${F%.yaml}"; tail -12 "$OUT/log-$F.txt"; }; gather
    case "$F" in 08-*) bash "$HERE/xmas.sh" off >> "$OUT/prepare.txt" 2>&1 ;; 09-*) bash "$HERE/spin-rules.sh" discount >> "$OUT/prepare.txt" 2>&1 ;; esac
  done
  cp /tmp/server.log "$OUT/server-log.txt" 2>/dev/null
  xcrun simctl shutdown "$UDID" 2>/dev/null; rm -f "$OUT/.start"
done
pkill -f "server/server.js" 2>/dev/null; exit 0
