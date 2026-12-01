#!/usr/bin/env bash
# Makes the customer account "sita" / "pass1234" on the TEST server (the server prints sign-up codes to its log
# because TEST_CODES=1). Usage: prepare.sh <server log file>   (never against the live site)
B=http://localhost:3111
LOG="$1"
curl -s -X POST $B/api/account/code -H 'Content-Type: application/json' -d '{"to":"sita@example.com"}' > /dev/null
sleep 1
CODE=$(grep -o 'TEST CODE sita@example.com [0-9]*' "$LOG" | tail -1 | awk '{print $4}')
TK=$(curl -s -X POST $B/api/account/verify -H 'Content-Type: application/json' -d "{\"to\":\"sita@example.com\",\"code\":\"$CODE\"}" | node -pe 'JSON.parse(require("fs").readFileSync(0)).ticket || ""')
curl -s -X POST $B/api/account/register -H 'Content-Type: application/json' -d "{\"ticket\":\"$TK\",\"password\":\"pass1234\",\"username\":\"sita\",\"name\":\"Sita Gurung\",\"phone\":\"9800000001\"}" | head -c 80; echo

# The test cafe is open all day, so "Now" orders work whatever time the test runs (the live cafe is 7 AM to 7 PM).
curl -s -c /tmp/pm-admin.jar -X POST $B/api/auth/login -H 'Content-Type: application/json' -d '{"password":"test-pass-123"}' > /dev/null
curl -s $B/api/content | node -e 'const c=JSON.parse(require("fs").readFileSync(0));c.brand.open="00:00";c.brand.close="23:59";delete c.soldOut;delete c.deliveryOff;delete c.tables;process.stdout.write(JSON.stringify(c))' > /tmp/pm-content.json
curl -s -b /tmp/pm-admin.jar -X PUT "$B/api/admin/content?force=1" -H 'Content-Type: application/json' --data-binary @/tmp/pm-content.json | head -c 120; echo
