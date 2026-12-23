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

# Cashback wheel (14 Dec 2026): switch it on, then sita gets one paid app order with a spin waiting (flow 09).
node -e '
const B = "http://localhost:3111";
const jar = require("fs").readFileSync("/tmp/pm-admin.jar", "utf8").split("\n").filter((l) => l && !l.startsWith("#") || l.startsWith("#HttpOnly_")).map((l) => l.split("\t")).filter((p) => p.length >= 7).map((p) => `${p[5]}=${p[6]}`).join("; ");
const call = async (m, p, body, h = {}) => { const r = await fetch(B + p, { method: m, headers: { "Content-Type": "application/json", ...h }, body: body ? JSON.stringify(body) : undefined }); let d = {}; try { d = await r.json(); } catch (e) {} return { s: r.status, d }; };
(async () => {
  const on = await call("PUT", "/api/admin/spin", { on: true, rules: "cashback" }, { Cookie: jar }); console.log("wheel on", on.s, on.d.on);
  const me = await call("POST", "/api/account/login", { id: "sita", password: "pass1234" }); const tk = me.d.token; console.log("sita token", Boolean(tk));
  const c = (await call("GET", "/api/content")).d; let it, label = "";
  for (const g of c.menu.categories) for (const i of g.items || []) for (const p of i.prices || i.sizes || []) if (!it && p.price > 0 && !p.whole && i.available !== false) { it = i; label = p.label || p.name || ""; }
  let o = null;
  for (const type of ["pickup", "dinein", "delivery"]) {
    const r = await call("POST", "/api/orders", { type, name: "Sita Gurung", phone: "9800000001", address: "Sigreni, Hetauda-12", lines: [{ itemId: it.id, label, qty: 3 }], source: "app", payment: { method: "later" } }, { Authorization: "Bearer " + tk });
    console.log("order", type, r.s, JSON.stringify(r.d).slice(0, 120)); if (r.s === 200) { o = r.d; break; }
  }
  if (!o) return;
  const pd = await call("PATCH", `/api/desk/orders/${o.id}`, { paid: true }, { Cookie: jar }); console.log("paid", pd.s);
  const v = await call("GET", `/api/orders/${o.id}/spin?key=${o.key}`); console.log("spin", v.d.state);
  // back to the live rules (every spin wins a discount); flow 09 switches to cashback for itself
  const back = await call("PUT", "/api/admin/spin", { rules: "discount" }, { Cookie: jar }); console.log("wheel rules", back.d.rules);
})();
'
