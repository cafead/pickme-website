// Two weeks of made-up sales for the iPad app's test server, so graphs have something to draw.
//   node tests/ipad/history.js make http://localhost:3111 test-pass-123     (server running: makes real bills, counts some stock)
//   node tests/ipad/history.js spread <DATA_DIR>                             (server stopped: copies those bills over 21 days)
const fs = require('fs');
const path = require('path');

const [, , what, where, pass] = process.argv;
const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
async function make() {
  const call = async (m, p, body, t) => { const r = await fetch(where + p, { method: m, headers: { 'Content-Type': 'application/json', 'X-PM-Auth': t || '' }, body: body && JSON.stringify(body) }); return r.json().catch(() => ({})); };
  const t = (await call('POST', '/api/ipad/login', { password: pass, device: 'Test iPad' })).token;
  const c = await call('GET', '/api/content', null, t);
  const items = c.menu.categories.flatMap((g) => g.items.map((i) => ({ g, i }))).filter((x) => (x.i.prices || []).length);
  const pick = (n) => Array.from({ length: n }, () => { const { i } = items[Math.floor(rnd() * Math.min(items.length, 26))]; const p = i.prices[0]; return { key: `${i.id}|${p.label}`, name: i.name, label: p.label || '', price: p.price, qty: 1 + Math.floor(rnd() * 2) }; });
  let ok = 0;
  for (let k = 0; k < 24; k += 1) {
    const r = await call('POST', '/api/desk/bills', { lines: pick(1 + (k % 4)), payment: k % 5 < 2 ? 'Cash' : 'Fonepay', table: String(1 + (k % 5)), ref: `hist${k}x${Date.now()}`, ...(k % 9 === 4 ? { discount: { kind: 'percent', value: 10, reason: 'Regular guest' } } : {}) }, t);
    if (r.id || r.bill || r.no) ok += 1; else if (k < 2) console.log(JSON.stringify(r).slice(0, 300));
  }
  const s = await call('GET', '/api/desk/supplies', null, t);
  let n = 0; for (const i of (s.items || []).slice(0, 18)) { const low = 2 + (n % 3); await call('PATCH', `/api/desk/supplies/${i.id}`, { low }, t); await call('POST', `/api/desk/supplies/${i.id}/set`, { left: n === 2 ? 0 : n % 6 === 1 ? 1 : low + 3 + (n % 5) }, t); n += 1; }
  console.log(`${ok} bills made, ${n} things counted`);
}
function spread() {
  const f = path.join(where, 'bills.json'); const d = JSON.parse(fs.readFileSync(f, 'utf8')); const base = d.bills.slice(); let no = d.next || base.length + 1; const out = [];
  const NP = 345 * 60e3; const mid = Math.floor((Date.now() + NP) / 864e5) * 864e5 - NP; const nowH = (Date.now() - mid) / 36e5;
  for (let day = 21; day >= 0; day -= 1) {
    const wd = new Date(mid - day * 864e5 + NP).getUTCDay(); const many = Math.round((wd === 6 || wd === 5 ? 26 : 17) * (0.8 + rnd() * 0.5) * (1 + (21 - day) * 0.012));
    for (let k = 0; k < many; k += 1) {
      const h = 7.2 + 12.6 * (rnd() < 0.45 ? 0.22 + rnd() * 0.2 : 0.55 + rnd() * 0.42); if (day === 0 && h > nowH - 0.2) continue;
      const at = new Date(mid - day * 864e5 + h * 36e5).toISOString(); const b = JSON.parse(JSON.stringify(base[Math.floor(rnd() * base.length)]));
      b.id = `h${day}x${k}${b.id}`; b.no = `PM-${String(no).padStart(5, '0')}`; no += 1; b.at = at; if (b.paidAt) b.paidAt = at; delete b.ref; delete b.orderId; out.push(b);
    }
  }
  d.bills = [...out.sort((a, b) => (a.at < b.at ? 1 : -1))]; d.next = no; fs.writeFileSync(f, JSON.stringify(d)); console.log(`${out.length} bills over 22 days`);
}
(what === 'make' ? make() : Promise.resolve(spread())).catch((e) => { console.error(e); process.exit(1); });
