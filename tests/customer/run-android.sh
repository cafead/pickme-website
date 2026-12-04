#!/usr/bin/env bash
# Runs on a GitHub Android emulator (.github/workflows/customer-test-emu.yml). The test server runs on this machine.
set -u
APP=np.com.pickmecafe.app
OUT="${OUT:-$PWD/out}"; mkdir -p "$OUT"
cd "$(dirname "$0")"; HERE="$PWD"
export PATH="$PATH:$HOME/.maestro/bin"; export MAESTRO_CLI_NO_ANALYTICS=1
shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true; }
gather() { find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done; }
flow() { echo "=== $1 $(date +%T)"; ( cd "$OUT" && timeout 900 maestro test "$HERE/flows/$1" > "$OUT/log-$1.txt" 2>&1 ); local r=$?; echo "    exit $r"; [ $r -ne 0 ] && { shot "FAILED-${1%.yaml}"; tail -12 "$OUT/log-$1.txt"; }; gather; return 0; }
touch "$OUT/.start"
sleep 40; adb shell input keyevent KEYCODE_WAKEUP; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell getprop ro.build.version.release > "$OUT/android-version.txt"
adb install -r "$APK" | tail -1
adb logcat -c
bash "$HERE/prepare.sh" /tmp/server.log > "$OUT/prepare.txt" 2>&1
# tests/customer/only.txt, when it lists checks, runs just those (owner: re-test only what a fix touches)
LIST=$(grep -v '^#' "$HERE/only.txt" 2>/dev/null | xargs); [ -z "$LIST" ] && LIST=$(cd "$HERE/flows" && ls *.yaml)
for f in $LIST; do flow $f; done
adb logcat -d -s ReactNativeJS:V AndroidRuntime:E | tail -200 > "$OUT/logcat.txt"
ls "$OUT" | wc -l
