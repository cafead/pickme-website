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
