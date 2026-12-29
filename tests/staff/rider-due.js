// What the rider takes at the door (29 Dec 2026): when staff give a discount on a "pay later" bill, the rider's list and
// the counter's list must both ask for the bill's total (`due`), also for an order whose own total was never lowered.
// Starts its own server with an empty data folder; it never touches the live site.
//   node tests/staff/rider-due.js        (PORT is optional)
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 3179;
const BASE = `http://localhost:${PORT}`;
const PW = 'test-pass-123';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-due-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed += 1; };
const tok = {};
async function call(as, method, url, body) {
  const headers = { 'Content-Type': 'application/json', ...(tok[as] ? { 'X-PM-Auth': tok[as] } : {}) };
  const r = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { s: r.status, d: await r.json().catch(() => ({})) };
}
const login = async (as, b) => { tok[as] = (await call('', 'POST', '/api/auth/login', { app: true, ...b })).d.token; };
let srv;
async function start() {
  srv = spawn(process.execPath, [path.join(__dirname, '../../server/server.js')], { env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: PW, PORT: String(PORT), ROUTES: 'off', LAUNCH_AT: '2026-01-01T00:00:00+05:45' }, stdio: ['ignore', 'pipe', 'inherit'] });
  srv.stdout.resume();
  for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch (e) { /* starting */ } await wait(250); }
}
const stop = () => new Promise((r) => { srv.once('exit', r); srv.kill(); });
const rider = async (id) => { const d = (await call('rider', 'GET', '/api/driver/orders')).d; return [...d.active, ...d.done].find((o) => o.id === id) || {}; };
const desk = async (id) => (await call('staff', 'GET', '/api/desk/orders')).d.find((o) => o.id === id) || {};

async function run() {
  await login('owner', { password: PW });
  for (const [u, role] of [['anita', 'staff'], ['pempa', 'driver']]) await call('owner', 'POST', '/api/admin/staff', { name: u, username: u, password: 'pass1234', role, phone: '9800000001' });
  await login('staff', { username: 'anita', password: 'pass1234' }); await login('rider', { username: 'pempa', password: 'pass1234' });
  const it = (await call('owner', 'GET', '/api/content')).d.menu.categories.flatMap((g) => g.items || []).filter((i) => (i.prices || []).some((p) => p.price > 0) && !/cake/i.test(i.name))[3];
  const p0 = it.prices[0]; const line = { key: `${it.id}|${p0.label || ''}`, name: it.name, label: p0.label || '', price: p0.price, qty: 2 };
  const send = (n) => call('staff', 'POST', '/api/desk/orders/phone', { name: 'Ride', phone: `980000001${n}`, address: 'Main road', pay: 'cod', fee: 150, lines: [line] });
  const o = (await send(1)).d; const plain = (await send(2)).d;
  const full = p0.price * 2 + 150;
  check(o.id && (await rider(o.id)).due === full, `before the bill the rider takes the order's total (${full})`);
  const b = (await call('staff', 'POST', '/api/desk/bills', { orderId: o.id, payLater: true, ref: `riderdue${Date.now()}`, lines: [line, { key: '', name: 'Delivery charge', label: '', price: 150, qty: 1 }], discount: { kind: 'amount', value: 20, reason: 'Regular guest' } })).d;
  check(b.no && b.unpaid && b.total === full - 20, `the pay-later bill with Rs 20 off is ${b.total}`);
  check((await rider(o.id)).due === b.total, 'the rider sees the bill total');
  check((await desk(o.id)).due === b.total, 'the counter sees the same');
  check((await rider(plain.id)).due === full, 'an order without a bill keeps its own total');
  // An order billed before the order's own total followed its bill: only `due` says the right money.
  await stop();
  const f = path.join(dir, 'orders.json'); const all = JSON.parse(fs.readFileSync(f, 'utf8'));
  const old = all.find((v) => v.id === o.id); old.total = full; delete old.billed; fs.writeFileSync(f, JSON.stringify(all));
  await start();
  const r = await rider(o.id);
  check(r.total === full && r.due === b.total && (await desk(o.id)).due === b.total, `an older order still says ${full}, but the rider is asked to take ${b.total}`);
}

(async () => {
  try { await start(); await run(); } catch (e) { check(false, e.stack); } finally { await stop(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
