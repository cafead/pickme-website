#!/usr/bin/env bash
# Runs on a GitHub Mac (see .github/workflows/staff-test-ios.yml): the staff app on iPhone simulators, against a
# test server on the same machine (http://localhost:3111). Screenshots and logs go to $OUT/<phone>.
# Usage: run-ios.sh <path to the .app> "<simulator name>" [more names]
set -u
APPID=np.com.pickmecafe.staff
APP_PATH="$1"; shift
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/tests/staff"
OUT_ALL="${OUT:-$ROOT/out}"; mkdir -p "$OUT_ALL"
export PATH="$PATH:$HOME/.maestro/bin"
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
xcrun simctl list devices available > "$OUT_ALL/simulators.txt"
. "$(cd "$(dirname "$0")/.." && pwd)/ios-plain-keyboard.sh"
for NAME in "$@"; do
  UDID=$(xcrun simctl list devices available | grep -F "$NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
  [ -z "$UDID" ] && { echo "no simulator called $NAME"; continue; }
  SAFE=$(echo "$NAME" | tr ' ()' '---' | tr -s '-')
  OUT="$OUT_ALL/ios-$SAFE"; mkdir -p "$OUT"; touch "$OUT/.start"
  echo "##### $NAME ($UDID) $(date +%T)"
  # a fresh test server with a day's data for each phone
  pkill -f "server/server.js" 2>/dev/null; sleep 1; rm -rf /tmp/pm-test
  ( cd "$ROOT" && DATA_DIR=/tmp/pm-test ADMIN_PASSWORD=test-pass-123 PORT=3111 ROUTES=off TEST_CODES=1 TEST_HOOKS=1 LAUNCH_AT=2020-01-01T00:00:00Z nohup node server/server.js > "$OUT/server-log.txt" 2>&1 & )
  sleep 4; curl -sf localhost:3111/api/content > /dev/null && echo "test server is up"
  plain_keyboard "$UDID"
  xcrun simctl boot "$UDID" 2>/dev/null; xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1
  xcrun simctl install "$UDID" "$APP_PATH" && echo "app installed"
  # Start Maestro's iPhone helper once before the first check: on a cold simulator it takes longer than the
  # 4-minute limit, and the first check used to fail with "iOS driver not ready in time" and run again
  ( cd "$OUT" && maestro --device "$UDID" hierarchy > "$OUT/warm-up.txt" 2>&1 ) & wp=$!
  ( sleep 600; kill $wp 2>/dev/null ) & ww=$!
  if wait $wp; then echo "Maestro ready $(date +%T)"; else echo "Maestro warm-up did not finish $(date +%T)"; fi; kill $ww 2>/dev/null
  shot() { xcrun simctl io "$UDID" screenshot "$OUT/$1.png" > /dev/null 2>&1 || true; }
  gather() { find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done; }
  once() { ( cd "$OUT" && maestro --device "$UDID" test "$HERE/flows-ios/$1" > "$OUT/log-$1.txt" 2>&1 ) & local pid=$!
    ( sleep 900; kill $pid 2>/dev/null ) & local w=$!
    wait $pid; local r=$?; kill $w 2>/dev/null; return $r; }
  flow() { # a failed flow gets one more try (as on Android); FIRST-TRY-<flow>.png and first-try-log-<flow>.txt are kept
    echo "=== $1 $(date +%T)"; once "$1"; local r=$?
    if [ $r -ne 0 ]; then shot "FIRST-TRY-${1%.yaml}"; mv -f "$OUT/log-$1.txt" "$OUT/first-try-log-$1.txt"; tail -6 "$OUT/first-try-log-$1.txt"
      xcrun simctl terminate "$UDID" "$APPID" 2>/dev/null; sleep 3; echo "    again $(date +%T)"; once "$1"; r=$?; fi
    echo "    exit $r"; [ $r -ne 0 ] && { shot "FAILED-${1%.yaml}"; tail -15 "$OUT/log-$1.txt"; }; gather; return 0
  }
  flow 01-login-owner.yaml
  node "$HERE/seed.js" http://localhost:3111 > "$OUT/seed.txt" 2>&1
  grep "^FAIL" "$OUT/seed.txt" > "$OUT/SEED-CHECKS-FAILED.txt" || rm -f "$OUT/SEED-CHECKS-FAILED.txt"
  flow 02-owner-screens.yaml
  flow 03-keyboard.yaml
  flow 04-billing.yaml
  flow 05-staff.yaml
  flow 06-rider.yaml
  flow 07-second-owner.yaml
  xcrun simctl spawn "$UDID" log show --last 40m --predicate 'process == "PickMeCafeStaff" AND (eventMessage CONTAINS "Error" OR eventMessage CONTAINS "error" OR eventMessage CONTAINS "javascript")' 2>/dev/null | tail -150 > "$OUT/device-log.txt"
  xcrun simctl shutdown "$UDID" 2>/dev/null
  rm -f "$OUT/.start"; ls "$OUT" | wc -l
done
pkill -f "server/server.js" 2>/dev/null
exit 0
