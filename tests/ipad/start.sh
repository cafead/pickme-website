#!/bin/sh
# A test cafe for the iPad app, with a day's orders and three weeks of sales. Everything in it is made up.
#   sh tests/ipad/start.sh [port, 3111]      login: empty ID, test-pass-123      Each start makes a new data folder in /tmp.
cd "$(dirname "$0")/../.." || exit 1
P=${1:-3111}
B=/tmp/pm-$P
D=$B-$(date +%s)
if [ -f "$B.pid" ]; then kill "$(cat "$B.pid")" 2>/dev/null; sleep 0.5; fi
run() {
  DATA_DIR="$D" ADMIN_PASSWORD=test-pass-123 PORT=$P TEST_HOOKS=1 TEST_CODES=1 TEST_SMS=1 ROUTES=off LAUNCH_AT=2020-01-01T00:00:00Z nohup node server/server.js > "$B.log" 2>&1 &
  echo $! > "$B.pid"
  i=0; while [ $i -lt 40 ]; do curl -s -o /dev/null "http://localhost:$P/api/content" && break; i=$((i+1)); sleep 0.25; done
}
run
node tests/staff/seed.js "http://localhost:$P" > "$B.seed.log" 2>&1
node tests/ipad/history.js make "http://localhost:$P" test-pass-123
sleep 1; kill "$(cat "$B.pid")"; sleep 0.5
node tests/ipad/history.js spread "$D"
run
echo "$D" > "$B.dir"
echo "ready on http://localhost:$P, data in $D, log $B.log"
