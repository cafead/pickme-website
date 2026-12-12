#!/usr/bin/env bash
# Runs on a GitHub Android emulator (see .github/workflows/staff-test.yml). The test server runs on this machine
# (the emulator reaches it at 10.0.2.2:3111). Screenshots, screen dumps and logs go to $OUT.
set -u
APP=np.com.pickmecafe.staff
OUT="${OUT:-$PWD/out}"; mkdir -p "$OUT"
cd "$(dirname "$0")"
export PATH="$PATH:$HOME/.maestro/bin"
export MAESTRO_CLI_NO_ANALYTICS=1
shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true; }
HERE="$PWD"
gather() { # Maestro leaves its screenshots next to the flows (or where it was started): bring them to $OUT
  find "$HERE" "$OUT" "$HOME/.maestro/tests" -name '*.png' -newer "$OUT/.start" 2>/dev/null | while read -r f; do [ "$(dirname "$f")" = "$OUT" ] || mv -f "$f" "$OUT/$(basename "$f")"; done
}
flow() {
  want "$1" || { echo "=== $1 skipped (ONLY=$ONLY)"; return 0; } # flow <file>: one Maestro flow; a failed flow does not stop the rest
  adb shell cmd statusbar collapse > /dev/null 2>&1 # a shade left open by the flow before hid the app from the next ones (Android 13, 3 Dec 2026)
  echo "=== $1 $(date +%T)"; ( cd "$OUT" && timeout 900 maestro test "$HERE/flows/$1" > "$OUT/log-$1.txt" 2>&1 ); local r=$?
  if [ $r -ne 0 ]; then
    # one more try from a fresh start: the emulator sometimes drops a tap or hangs a step (3 Dec 2026, Android 14:
    # "Sold out today" tapped and nothing opened; a tap on "Take a new order" never returned). Both tries are kept:
    # FIRST-TRY-<flow>.png and first-try-log-<flow>.txt; only a second failure makes FAILED-<flow>.png.
    shot "FIRST-TRY-${1%.yaml}"; mv -f "$OUT/log-$1.txt" "$OUT/first-try-log-$1.txt"; tail -6 "$OUT/first-try-log-$1.txt"
    adb shell am force-stop $APP; adb shell cmd statusbar collapse > /dev/null 2>&1; sleep 3
    echo "    again $(date +%T)"; ( cd "$OUT" && timeout 900 maestro test "$HERE/flows/$1" > "$OUT/log-$1.txt" 2>&1 ); r=$?
  fi
  echo "    exit $r"; [ $r -ne 0 ] && { shot "FAILED-${1%.yaml}"; tail -12 "$OUT/log-$1.txt"; }; gather; return 0
}
# ONLY="03,06" (from [only:03,06] in the commit message, see staff-test.yml) runs just those flows; 01 (the log-in)
# always runs and the self-update check is left out. Empty = every flow, as before (owner, 3 Dec 2026: re-test only
# what a change touches).
want() { [ -z "$ONLY" ] && return 0; local n="${1%%-*}"; [ "$n" = "01" ] && return 0; printf ',%s,' "$ONLY" | grep -q ",$n,"; }
touch "$OUT/.start"
# A slow emulator sometimes says "Pixel Launcher isn't responding" right after starting: give it time, then go home.
sleep 40; adb shell input keyevent KEYCODE_WAKEUP; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell settings put system screen_off_timeout 1800000 >/dev/null 2>&1
adb shell getprop ro.build.version.release > "$OUT/android-version.txt"; adb shell getprop ro.build.version.sdk >> "$OUT/android-version.txt"
adb install -r "$APK" | tail -1
# "Install unknown apps" for the app itself: what a staff phone already has once it has updated from inside the app.
adb shell appops set $APP REQUEST_INSTALL_PACKAGES allow
adb logcat -c

# ---- 1. the app updates itself, with nothing to tap (a fresh server: nothing is open, so the app may update)
flow 01-login-owner.yaml
if [ -z "$ONLY" ]; then
SIZE=$(stat -c%s "$APK")
curl -s -X POST localhost:3111/api/test/staff-latest -H 'Content-Type: application/json' -d "{\"build\":9999,\"url\":\"http://10.0.2.2:3111/api/test/staff.apk\",\"size\":$SIZE}" > /dev/null
before=$(adb shell dumpsys package $APP | grep -m1 lastUpdateTime)
adb shell am force-stop $APP; adb shell monkey -p $APP -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 90; shot u1-update-coming            # the app has looked, downloaded and made the update ready
adb shell input keyevent KEYCODE_HOME; sleep 40; shot u2-after-leaving-the-app
after=$(adb shell dumpsys package $APP | grep -m1 lastUpdateTime)
adb shell cmd statusbar expand-notifications; sleep 2; shot u3-notifications; adb shell cmd statusbar collapse
{ echo "before: $before"; echo "after:  $after"; [ "$before" != "$after" ] && echo "RESULT: the app updated itself with nothing tapped" || echo "RESULT: NOT updated by itself"; } | tee "$OUT/self-update.txt"
adb shell dumpsys package $APP | grep -m3 -i "installerPackageName\|versionCode\|updateOwner" >> "$OUT/self-update.txt"
adb logcat -d | grep -i "ReactNativeJS\|AndroidRuntime\|PackageInstaller\|pmselfupdate\|np.com.pickmecafe\|INSTALL_" | grep -v "Cannot suspend" | tail -200 > "$OUT/logcat-update.txt"
curl -s -X POST localhost:3111/api/test/staff-latest -H 'Content-Type: application/json' -d '{}' > /dev/null   # no more update
fi

# ---- 2. every screen, with a full day's data
# Round 5 (3 Dec 2026): pop-up notifications for the seeded orders covered the Counter's header (bell, QR) and
# took the flows' taps on Android 12, 13, 14 and 15. The pop-ups are switched off for the screen flows; the
# self-update above still shows its notice in the shade.
adb shell settings put global heads_up_notifications_enabled 0 >/dev/null 2>&1
node seed.js http://localhost:3111 > "$OUT/seed.txt" 2>&1
grep "^FAIL" "$OUT/seed.txt" > "$OUT/SEED-CHECKS-FAILED.txt" || rm -f "$OUT/SEED-CHECKS-FAILED.txt"
flow 02-owner-screens.yaml
flow 03-keyboard.yaml
flow 04-billing.yaml
flow 05-staff.yaml
flow 06-rider.yaml
flow 07-second-owner.yaml
flow 08-build-9dec.yaml
maestro hierarchy > "$OUT/hierarchy-last.json" 2>/dev/null || true
adb logcat -d -s ReactNativeJS:V AndroidRuntime:E | tail -200 > "$OUT/logcat.txt"
ls -la "$OUT" | head -80
