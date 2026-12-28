#!/bin/sh
# Builds the iPad app for a browser and serves it with a test cafe behind it.   sh tests/ipad/build.sh [web port 4000] [cafe port 3111]
cd "$(dirname "$0")/../../ipad" || exit 1
W=${1:-4000}
P=${2:-3111}
export EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1
flock /tmp/pm-build.lock npx expo export --platform web --output-dir "/tmp/web-$W" > "/tmp/web-$W.build.log" 2>&1 || { cat "/tmp/web-$W.build.log"; exit 1; }
if ! curl -s -o /dev/null "http://localhost:$W/"; then
  nohup node ../tests/ipad/web.js "$W" "http://localhost:$P" "/tmp/web-$W" > "/tmp/web-$W.log" 2>&1 &
  sleep 0.5
fi
echo "http://localhost:$W"
