#!/usr/bin/env bash
# Switches the TEST server's Santa's wheel rules (discount|cashback) for flow 10 (never against the live site).
B=http://localhost:3111
curl -s -c /tmp/pm-admin.jar -X POST $B/api/auth/login -H 'Content-Type: application/json' -d '{"password":"test-pass-123"}' > /dev/null
curl -s -b /tmp/pm-admin.jar -X PUT "$B/api/admin/spin" -H 'Content-Type: application/json' -d "{\"on\":true,\"rules\":\"$1\"}" | head -c 120; echo
