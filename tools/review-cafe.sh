#!/bin/sh
# The made-up cafe for Apple's reviewer of the iPad app (App Review needs a sign-in that works, and must not get the real one).
# It runs apart from the live website, as its own small service, only while Apple reviews:
#   REVIEW_PASSWORD=<at least 12 letters and figures> PORT=<port> sh tools/review-cafe.sh
# Its https address goes into ipad/app.config.js (extra.reviewServer); the reviewer signs in with the ID "review" and that password.
# Every start makes a fresh cafe with invented guests, orders, bills and stock (the seed of tests/ipad/start.sh), dated today:
# start it again on the day of a review. NOTHING of the real cafe is in it, and it can send nothing: the server gets a clean
# environment (env -i), so no key for mail, SMS, Firebase, Fonepay, Google or Claude reaches it even when one is set
# where it runs, and notifications to iPhones (which need no key) go to a dead address.
cd "$(dirname "$0")/.." || exit 1
PASS=$REVIEW_PASSWORD
PORT=${PORT:-3190}
[ "${#PASS}" -ge 12 ] || { echo "Set REVIEW_PASSWORD, at least 12 letters and figures."; exit 1; }
[ "$PASS" != test-pass-123 ] || { echo "Not the password of the tests."; exit 1; }
D=$(mktemp -d "${TMPDIR:-/tmp}/review-cafe-XXXXXX") || exit 1
cafe() { # cafe <port>: replaces this shell, so that a stop signal reaches the server
  exec env -i PATH="$PATH" HOME="$D" NODE_ENV=production DATA_DIR="$D" ADMIN_PASSWORD="$PASS" PORT="$1" \
    HOST_REDIRECT=off ROUTES=off LAUNCH_AT=2020-01-01T00:00:00Z EXPO_PUSH_URL=http://127.0.0.1:9/ node server/server.js
}
# Filled on a port of its own; the public one opens when everything is there.
S=$((PORT + 1)); U=http://127.0.0.1:$S
start() { (cafe "$S") > "$D/start.log" 2>&1 & P=$!; i=0; until node -e 'fetch(process.argv[1]).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' "$U/api/content"; do i=$((i + 1)); [ $i -lt 80 ] || { cat "$D/start.log"; exit 1; }; sleep 0.25; done; }
stop() { kill "$P"; wait "$P" 2>/dev/null; }
start
node tests/staff/seed.js "$U" "$PASS" > "$D/seed.log" 2>&1 || { cat "$D/seed.log"; exit 1; }
node tests/ipad/history.js make "$U" "$PASS" || exit 1
# The staff logins of the seed have a password that anybody can read in this repository: each gets one nobody knows.
REVIEW_PASSWORD="$PASS" node - "$U" <<'JS' || exit 1
const B = process.argv[2]; const pass = process.env.REVIEW_PASSWORD;
(async () => {
  const go = async (m, p, body, t) => { const r = await fetch(B + p, { method: m, headers: { 'Content-Type': 'application/json', 'X-PM-Auth': t || '' }, body: body && JSON.stringify(body) }); if (!r.ok) throw new Error(`${m} ${p}: ${r.status}`); return r.json(); };
  const { token } = await go('POST', '/api/auth/login', { app: true, password: pass });
  const got = await go('GET', '/api/admin/staff', undefined, token);
  for (const s of Array.isArray(got) ? got : got.staff) await go('PATCH', `/api/admin/staff/${s.id}`, { password: require('crypto').randomBytes(24).toString('hex') }, token);
})().catch((e) => { console.error(e.message); process.exit(1); });
JS
stop
node tests/ipad/history.js spread "$D"
echo "The review cafe is open on port $PORT, data in $D."
cafe "$PORT"
