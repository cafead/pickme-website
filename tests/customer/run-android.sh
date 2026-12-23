#!/usr/bin/env bash
# Runs on a GitHub Android emulator (.github/workflows/customer-test-emu.yml). The test server runs on this machine.
set -u
APP=np.com.pickmecafe.app
OUT="${OUT:-$PWD/out}"; mkdir -p "$OUT"
cd "$(dirname "$0")"; HERE="$PWD"
export PATH="$PATH:$HOME/.maestro/bin"; export MAESTRO_CLI_NO_ANALYTICS=1
shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true; }
gather() { find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done; }
# flow 08 waits a lot while the snow falls: it gets more time
flow() { local LIMIT=900; case "$1" in 08-*) LIMIT=1500 ;; esac; echo "=== $1 $(date +%T)"; ( cd "$OUT" && timeout "$LIMIT" maestro test "$HERE/flows/$1" > "$OUT/log-$1.txt" 2>&1 ); local r=$?; echo "    exit $r"; [ $r -ne 0 ] && { shot "FAILED-${1%.yaml}"; tail -12 "$OUT/log-$1.txt"; }; gather; return 0; }
touch "$OUT/.start"
sleep 40; adb shell input keyevent KEYCODE_WAKEUP; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell getprop ro.build.version.release > "$OUT/android-version.txt"
adb install -r "$APK" | tail -1
adb logcat -c
bash "$HERE/prepare.sh" /tmp/server.log > "$OUT/prepare.txt" 2>&1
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
# 15 Dec 2026: the server's own Christmas dates (from 15 Dec) turned the look on for every check, and the falling snow
# kept the checks waiting; only flow 08 checks the look, so the others run with it off.
bash "$HERE/xmas.sh" off >> "$OUT/prepare.txt" 2>&1
for f in $LIST; do case "$f" in 08-*) bash "$HERE/xmas.sh" on >> "$OUT/prepare.txt" 2>&1 ;; 09-*) bash "$HERE/spin-rules.sh" cashback >> "$OUT/prepare.txt" 2>&1 ;; esac; flow $f; case "$f" in 08-*) bash "$HERE/xmas.sh" off >> "$OUT/prepare.txt" 2>&1 ;; 09-*) bash "$HERE/spin-rules.sh" discount >> "$OUT/prepare.txt" 2>&1 ;; esac; done
adb logcat -d -s ReactNativeJS:V AndroidRuntime:E | tail -200 > "$OUT/logcat.txt"
ls "$OUT" | wc -l
