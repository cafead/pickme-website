#!/usr/bin/env bash
# Switches the TEST server's Christmas look to Noel (on) or off, for flow 08 (never against the live site).
# Usage: xmas.sh on|off
B=http://localhost:3111
curl -s -c /tmp/pm-admin.jar -X POST $B/api/auth/login -H 'Content-Type: application/json' -d '{"password":"test-pass-123"}' > /dev/null
curl -s $B/api/content | ON="$1" node -e 'const c=JSON.parse(require("fs").readFileSync(0));c.christmas=Object.assign({},c.christmas,{on:process.env.ON==="on",look:"noel",from:"2020-01-01",to:"2099-12-31",snow:true,garland:true,sleigh:true});delete c.soldOut;delete c.deliveryOff;delete c.tables;process.stdout.write(JSON.stringify(c))' > /tmp/pm-xmas.json
curl -s -b /tmp/pm-admin.jar -X PUT "$B/api/admin/content?force=1" -H 'Content-Type: application/json' --data-binary @/tmp/pm-xmas.json | head -c 120; echo
