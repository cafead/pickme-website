#!/bin/zsh
# Pick Me: test both apps on the iPhone and iPad simulators on this Mac (owner, 3 Dec 2026: faster than GitHub's
# Intel Mac). Double-click it in ~/Desktop/CC. It downloads the newest test branch, builds the two apps for the
# simulator (only when they changed), runs the same Maestro checks as GitHub, and leaves the pictures and a
# summary in ~/Desktop/CC/iphone-test-results/<date-time>. Nothing goes live; nothing is sent to Apple.
#   BRANCH=v2.0.1 by default.   FULL=1 also runs the big iPhone.
set -u
BRANCH="${BRANCH:-v2.0.1}"
CC="$HOME/Desktop/CC"
# The code and its build folders stay OUTSIDE Desktop: the Mac syncs or indexes Desktop, and deleting big build
# folders there failed with "directory not empty" (3 Dec 2026). Results and the built apps still go to CC.
WORK="$HOME/Library/Caches/pickme-iphone-test"
STAMP=$(date +%Y%m%d-%H%M)
export OUT="$CC/iphone-test-results/$STAMP"
mkdir -p "$OUT"
exec > >(tee -a "$OUT/run-log.txt") 2>&1
echo "Pick Me iPhone / iPad test, branch $BRANCH, $(date)"
caffeinate -dimsu -w $$ &   # keeps the Mac awake while this runs

say_need() { echo ""; echo "STOP: $1"; echo "Tell Claude what this window says."; exit 1; }

# ---- 1. tools
xcodebuild -version >/dev/null 2>&1 || say_need "Xcode is not ready. Open Xcode once, accept the licence, then run this again."
xcodebuild -runFirstLaunch >/dev/null 2>&1 || true
command -v node >/dev/null 2>&1 || say_need "Node.js is missing (https://nodejs.org, the LTS installer)."
if ! xcrun simctl list devices available | grep -q "iPhone"; then
  echo "Downloading the iPhone simulator (about 7 GB, once)..."
  xcodebuild -downloadPlatform iOS || say_need "The iPhone simulator could not be downloaded (Xcode > Settings > Components)."
fi
if ! command -v pod >/dev/null 2>&1; then
  echo "Installing CocoaPods (once)..."
  if command -v brew >/dev/null 2>&1; then brew install cocoapods; else sudo gem install cocoapods; fi
  command -v pod >/dev/null 2>&1 || say_need "CocoaPods did not install."
fi
if ! /usr/libexec/java_home >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then echo "Installing Java 17 (once, for the test tool)..."; brew install --cask temurin@17; fi
  /usr/libexec/java_home >/dev/null 2>&1 || say_need "Java is missing (https://adoptium.net, Temurin 17, macOS .pkg)."
fi
export PATH="$PATH:$HOME/.maestro/bin"
command -v maestro >/dev/null 2>&1 || { echo "Installing Maestro (once)..."; curl -fsSL "https://get.maestro.mobile.dev" | bash; }
command -v maestro >/dev/null 2>&1 || say_need "Maestro did not install."

# ---- 2. the code (a public repository: no sign-in)
if [ -d "$WORK/.git" ]; then
  git -C "$WORK" fetch -q --depth 1 origin "$BRANCH" && git -C "$WORK" checkout -q -f FETCH_HEAD || say_need "Could not download the code (internet?)."
else
  git clone -q --depth 1 --branch "$BRANCH" https://github.com/cafead/pickme-website "$WORK" || say_need "Could not download the code (internet?)."
fi
cd "$WORK"
echo "commit $(git rev-parse --short HEAD): $(git log -1 --format=%s | cut -c1-90)" | tee "$OUT/README.txt"
npm ci --omit=dev --silent || say_need "npm could not install the test server's packages."

# ---- 3. build the apps for the simulator (only when that app's folder changed)
build() { # build <folder> <name>
  local dir=$1 name=$2 hash keep="$CC/pickme-iphone-test-apps/$2"
  # "server=..." is part of the key: builds made before 3 Dec 20:40 were missing the test-server address
  hash=$( (git ls-files -s "$dir"; echo "server=http://localhost:3111 r2") | shasum | cut -c1-16)
  if [ -f "$keep/.hash" ] && [ "$(cat "$keep/.hash")" = "$hash" ] && [ -d "$keep/$name.app" ]; then echo "$name: unchanged, using the last build"; return 0; fi
  echo "Building $name for the simulator ($(date +%T); the first time takes 15 to 30 minutes)..."
  # The test-server address must be there while xcodebuild runs too: that is when the app's code is bundled.
  # Without it the test app talks to the LIVE website (seen 3 Dec 2026).
  # expo prebuild --clean could not delete the old ios/build folder (ENOTEMPTY, 3 Dec): remove it here first
  # The big build folder lives outside Desktop (iCloud and Spotlight touch files there while they are being deleted)
  local DD="$HOME/Library/Caches/pickme-iphone-build/$name"
  pkill -f XCBBuildService 2>/dev/null; rm -rf "$dir/ios" "$DD" 2>/dev/null || { sleep 5; rm -rf "$dir/ios" "$DD"; }
  ( export BUILD_NUMBER=900 EXPO_PUBLIC_PM_SERVER=http://localhost:3111 EXPO_NO_TELEMETRY=1 CI=1
    exec > "$OUT/xcodebuild-$name.txt" 2>&1
    cd "$dir" && npm ci --no-audit --no-fund && npx expo prebuild --platform ios --no-install --clean \
    && cd ios && pod install --silent \
    && WS=$(ls -d *.xcworkspace | head -1) && xcodebuild -workspace "$WS" -scheme "${WS%.xcworkspace}" -configuration Release -sdk iphonesimulator \
       -destination 'generic/platform=iOS Simulator' -derivedDataPath "$DD" ARCHS=$(uname -m) ONLY_ACTIVE_ARCH=YES CODE_SIGNING_ALLOWED=NO COMPILER_INDEX_STORE_ENABLE=NO \
       ) || { tail -40 "$OUT/xcodebuild-$name.txt" 2>/dev/null; say_need "The $name app did not build (log: xcodebuild-$name.txt)."; }
  # Never test with an app that would reach the live website
  grep -aq "localhost:3111" "$DD"/Build/Products/Release-iphonesimulator/*.app/main.jsbundle \
    || say_need "The $name test app was built without the test-server address, so it would use the live website. Stopped."
  mkdir -p "$keep" && rm -rf "$keep/$name.app" && cp -R "$DD"/Build/Products/Release-iphonesimulator/*.app "$keep/$name.app" && echo "$hash" > "$keep/.hash"
  echo "$name built $(date +%T)"
}
# Owner, 4 Dec 2026: the staff app is no longer tested (too slow); only the customers' app is built and checked.
build app Customer

# ---- 4. the checks: a small iPhone only (FULL=1 adds the big iPhone)
SMALL=$(xcrun simctl list devices available | grep -oE "iPhone (SE \(3rd generation\)|16e|17e)" | head -1)
[ -z "$SMALL" ] && SMALL=$(xcrun simctl list devices available | grep -oE "iPhone 1[5-7]( |$)" | head -1 | xargs)
IPAD=$(xcrun simctl list devices available | grep -oE "iPad \(A1[0-9]\)" | sort -r | head -1)
[ -z "$IPAD" ] && IPAD=$(xcrun simctl list devices available | grep -E "^ +iPad" | grep -v mini | head -1 | sed -E 's/ \([0-9A-F-]{36}\).*//' | xargs)
# Owner, 4 Dec 2026: no iPad checks for either app (very few customers use an iPad).
IPAD=""
BIG=""; [ "${FULL:-}" = "1" ] && BIG=$(xcrun simctl list devices available | grep -oE "iPhone 1[67] Pro Max" | sort -r | head -1)
echo "devices: [$SMALL] [$IPAD] [$BIG]"
bash tests/customer/run-ios.sh "$CC/pickme-iphone-test-apps/Customer/Customer.app" ${SMALL:+"$SMALL"} ${IPAD:+"$IPAD"} ${BIG:+"$BIG"}
pkill -f "server/server.js" 2>/dev/null

# ---- 5. summary
{ echo ""; echo "SUMMARY $(date +%T)"; grep -hE "^=== |    exit|    again" "$OUT/run-log.txt"; echo ""; echo "Problems:"; find "$OUT" -name 'FAILED-*.png' -o -name 'FIRST-TRY-*.png' | sed "s|$OUT/||"; } > "$OUT/SUMMARY.txt"
cat "$OUT/SUMMARY.txt"
echo ""; echo "Done. Tell Claude: iPhone test finished ($STAMP)."
open "$OUT"
