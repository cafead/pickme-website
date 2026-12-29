#!/usr/bin/env bash
# Runs on a GitHub Mac (see .github/workflows/owner-test-ios.yml): the owner's iPad app on iPad simulators, against a
# test cafe on the same machine (http://localhost:3111). Pictures and logs go to $OUT/ipad-<name>.
# Usage: run-ios.sh <path to the .app> "<simulator name>" [more names]      ONLY="01,07" runs only those (01 always runs)
set -u
APPID=np.com.pickmecafe.owner
APP_PATH="$1"; shift
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/tests/ipad"
OUT_ALL="${OUT:-$ROOT/out}"; mkdir -p "$OUT_ALL"
PORT=${PM_PORT:-3111} # the app built by the workflow asks 3111
CAFE=http://localhost:$PORT
export PATH="$PATH:$HOME/.maestro/bin"
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
xcrun simctl list devices available > "$OUT_ALL/simulators.txt"
. "$ROOT/tests/ios-plain-keyboard.sh"
FAILED=0; RAN=0
stop_pid() { [ -f "$1" ] && kill "$(cat "$1")" 2>/dev/null; rm -f "$1"; }
for NAME in "$@"; do
  UDID=$(xcrun simctl list devices available | grep -F "$NAME (" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
  [ -z "$UDID" ] && { echo "no simulator called $NAME"; FAILED=$((FAILED+1)); continue; }
  SAFE=$(echo "$NAME" | tr ' ()' '---' | tr -s '-' | sed 's/-$//')
  OUT="$OUT_ALL/ipad-$SAFE"; mkdir -p "$OUT"; touch "$OUT/.start"
  echo "##### $NAME ($UDID) $(date +%T)"
  # a new test cafe with a day's orders for each iPad, and the made-up 3D page in both 3D places
  ( cd "$ROOT" && sh tests/ipad/start.sh $PORT ) > "$OUT/cafe-start.txt" 2>&1; tail -1 "$OUT/cafe-start.txt"
  curl -sf "$CAFE/api/content" > /dev/null || { echo "the test cafe did not start"; cat "$OUT/cafe-start.txt"; exit 1; }
  node "$HERE/fake-3d.js" "$CAFE" test-pass-123 | tee "$OUT/fake-3d.txt"
  plain_keyboard "$UDID"
  xcrun simctl boot "$UDID" 2>/dev/null; xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1
  xcrun simctl install "$UDID" "$APP_PATH" && echo "app installed"
  node "$HERE/sim-helper.js" serve "$UDID" 3112 > "$OUT/helper-log.txt" 2>&1 & echo $! > /tmp/pm-sim-helper.pid
  sleep 1; echo "finger enrolled: $(curl -s localhost:3112/enrol)"
  # Start Maestro's helper once before the first check: on a cold simulator it takes longer than its 4-minute limit
  ( cd "$OUT" && maestro --device "$UDID" hierarchy > "$OUT/warm-up.txt" 2>&1 ) & wp=$!
  ( sleep 600; kill $wp 2>/dev/null ) & ww=$!
  if wait $wp; then echo "Maestro ready $(date +%T)"; else echo "Maestro warm-up did not finish $(date +%T)"; fi; kill $ww 2>/dev/null
  shot() { xcrun simctl io "$UDID" screenshot "$OUT/$1.png" > /dev/null 2>&1 || true; }
  gather() { find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done; }
  once() { ( cd "$OUT" && exec maestro --device "$UDID" test "$HERE/flows/$1" > "$OUT/log-$1.txt" 2>&1 ) & local pid=$!
    ( sleep "$2"; kill $pid 2>/dev/null ) & local w=$!
    wait $pid; local r=$?; kill $w 2>/dev/null; return $r; }
  flow() { # <file> <seconds at most>: a failed flow gets one more try; FIRST-TRY-<flow>.png and first-try-log-<flow>.txt are kept
    local n="${1%%-*}"
    [ -n "${NOT_IN:-}" ] && return 0
    if [ -n "${ONLY:-}" ] && [ "$n" != "01" ]; then case ",$ONLY," in *",$n,"*) ;; *) return 0 ;; esac; fi
    RAN=$((RAN+1)); echo "=== $1 $(date +%T)"; once "$1" "$2"; local r=$?
    if [ $r -ne 0 ]; then
      shot "FIRST-TRY-${1%.yaml}"; mv -f "$OUT/log-$1.txt" "$OUT/first-try-log-$1.txt"; tail -6 "$OUT/first-try-log-$1.txt"
      xcrun simctl terminate "$UDID" "$APPID" 2>/dev/null; sleep 3; echo "    again $(date +%T)"; once "$1" "$2"; r=$?
    fi
    echo "    exit $r"
    if [ $r -ne 0 ]; then FAILED=$((FAILED+1)); echo "$NAME: $1" >> "$OUT_ALL/FAILED.txt"; shot "FAILED-${1%.yaml}"; tail -15 "$OUT/log-$1.txt"; fi
    gather
  }
  NOT_IN=''; before=$FAILED; flow 01-sign-in.yaml 900
  # without a sign-in every other flow only waits and fails: said here once, and an hour is saved
  if [ $FAILED -gt $before ]; then echo "$NAME: not signed in, so the other flows were left out"; NOT_IN=1; else NOT_IN=''; fi
  flow 02-lock.yaml 600
  flow 03-home-looks.yaml 900
  flow 04-notes.yaml 900
  flow 05-parts-lying.yaml 1800
  flow 06-parts-standing.yaml 1800
  flow 07-3d.yaml 900
  flow 08-panels.yaml 900
  echo "--- the end of each flow's own log"; for f in "$OUT"/log-*.txt; do echo "[$(basename "$f")]"; grep -E 'FAILED|WARNED|Assert|No visible' "$f" | head -12; done
  # what the app itself reported as broken while the test went through it
  node "$HERE/sim-helper.js" faults "$CAFE" test-pass-123 > "$OUT/faults-the-app-reported.txt" 2>&1
  [ -s "$OUT/faults-the-app-reported.txt" ] && { echo "The app reported faults:"; head -20 "$OUT/faults-the-app-reported.txt"; }
  # a picture named "lying" that is taller than wide means the simulator did not turn
  for f in "$OUT"/*lying*.png; do [ -f "$f" ] || continue; w=$(sips -g pixelWidth "$f" | awk '/pixelWidth/{print $2}'); h=$(sips -g pixelHeight "$f" | awk '/pixelHeight/{print $2}'); [ "${w:-1}" -lt "${h:-0}" ] && echo "$(basename "$f") ${w}x$h" >> "$OUT/NOT-TURNED.txt"; done
  xcrun simctl spawn "$UDID" log show --last 90m --predicate 'process == "PickMeOwner" AND (messageType == error OR messageType == fault OR eventMessage CONTAINS "javascript")' 2>/dev/null | tail -200 > "$OUT/device-log.txt"
  cp "$HOME"/Library/Logs/DiagnosticReports/PickMeOwner* "$OUT/" 2>/dev/null && echo "The app closed by itself: see the PickMeOwner reports"
  cp /tmp/pm-$PORT.log "$OUT/server-log.txt" 2>/dev/null
  stop_pid /tmp/pm-sim-helper.pid; stop_pid /tmp/pm-$PORT.pid
  xcrun simctl shutdown "$UDID" 2>/dev/null
  rm -f "$OUT/.start"; echo "$(ls "$OUT"/*.png 2>/dev/null | wc -l | tr -d ' ') pictures"
done
echo "$RAN flows, $FAILED failed" | tee "$OUT_ALL/RESULT.txt"
[ "$FAILED" -eq 0 ]
