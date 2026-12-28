// No order may vanish (28 Dec 2026): orders are sent while the counter, the rider, the customer and the owner change other
// orders in every way there is. A step that reads the list of orders, waits for something and then saves the list it read
// wipes the orders sent meanwhile. Starts its own server with an empty data folder; it never touches the live site.
//   node tests/orders/no-lost-orders.js        (PORT and ROUNDS are optional; SERVER=<folder with server/> tests other code)
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.PORT) || 3178;
const BASE = `http://localhost:${PORT}`;
const ROUNDS = Number(process.env.ROUNDS) || 6;
const PW = 'test-pass-123';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-orders-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed += 1; };

const tok = {};
let guests = 0;
async function call(as, method, url, body) {
  // every guest comes from an address of its own, as in life
  const headers = { 'Content-Type': 'application/json', ...(tok[as] ? { 'X-PM-Auth': tok[as] } : { 'X-Forwarded-For': `10.0.${(guests >> 8) & 255}.${(guests += 1) & 255}` }) };
  const r = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { s: r.status, d };
}
const login = async (as, b) => { tok[as] = (await call('', 'POST', '/api/auth/login', { app: true, ...b })).d.token; };

async function run() {
  await login('owner', { password: PW });
  for (const [u, role] of [['anita', 'staff'], ['pempa', 'driver']]) await call('owner', 'POST', '/api/admin/staff', { name: u, username: u, password: 'pass1234', role, phone: '9800000001' });
  await login('staff', { username: 'anita', password: 'pass1234' });
  await login('rider', { username: 'pempa', password: 'pass1234' });
  const c = (await call('owner', 'GET', '/api/content')).d; c.brand.open = '00:00'; c.brand.close = '23:59'; // open at any hour the test runs
  for (const k of ['soldOut', 'deliveryOff', 'tables']) delete c[k];
  await call('owner', 'PUT', '/api/admin/content', c);
  const it = c.menu.categories.flatMap((g) => g.items || []).filter((i) => (i.prices || []).some((p) => p.price > 0) && !/cake/i.test(i.name))[3];
  const p0 = it.prices[0]; const label = p0.label || '';
  let n = 0;
  const online = (method) => { n += 1; const pay = method === 'later' ? {} : { txn: `T${n}000` }; return call('', 'POST', '/api/orders', { name: 'Guest', phone: `98${String(10000000 + n)}`, type: 'pickup', lines: [{ itemId: it.id, label, qty: 1 }], payment: { method, ...pay }, method, ...pay }); };
  const phone = () => { n += 1; return call('staff', 'POST', '/api/desk/orders/phone', { name: 'Ride', phone: `98${String(10000000 + n)}`, address: 'Main road', pay: 'cod', fee: 150, lines: [{ key: `${it.id}|${label}`, name: it.name, label, price: p0.price, qty: 1 }] }); };
  const bill = (o, line = p0.price) => call('staff', 'POST', '/api/desk/bills', { orderId: o.id, payLater: true, ref: `nolost${n}${Date.now()}`, lines: [{ key: `${it.id}|${label}`, name: it.name, label, price: line, qty: 1 }] });
  const all = async () => new Map((await call('staff', 'GET', '/api/desk/orders')).d.map((o) => [o.id, o]));

  const made = []; const lost = new Map(); const refused = new Set(); const seen = new Map();
  // One step on order `o`, while guests send three orders in the same moment.
  async function during(what, step, may) {
    const [r, ...sent] = await Promise.all([step(), ...[0, 1, 3].map((ms) => wait(ms).then(() => online('later')))]);
    seen.set(what, (seen.get(what) || 0) + 1);
    if (r.s >= 300 && !may) refused.add(`${what}: ${r.s} ${r.d.error || ''}`);
    const now = await all();
    for (const s of sent) { if (!s.d.id) { refused.add(`a new order: ${s.s} ${s.d.error || ''}`); continue; } made.push(s.d); if (!now.has(s.d.id)) lost.set(what, (lost.get(what) || 0) + 1); }
    return r.d;
  }
  const D = (id, step) => `/api/desk/orders/${id}/${step}`; const R = (id, step) => `/api/driver/orders/${id}/${step}`;

  for (let i = 0; i < ROUNDS; i += 1) {
    let o = (await online('esewa')).d; made.push(o); await bill(o);
    await during('paid ticked and done, bill printed', () => call('staff', 'PATCH', `/api/desk/orders/${o.id}`, { paid: true, status: 'done' }));
    o = (await online('esewa')).d; made.push(o); await bill(o);
    await call('staff', 'PATCH', `/api/desk/orders/${o.id}`, { paid: true });
    const b1 = (await call('owner', 'GET', '/api/desk/bills')).d.bills.find((b) => b.orderId === o.id);
    await during('paid tick taken off again', () => call('staff', 'PATCH', `/api/desk/orders/${o.id}`, { paid: false }));
    const b2 = (await call('owner', 'GET', '/api/desk/bills')).d.bills.find((b) => b.orderId === o.id);
    if (!i) check(b1 && !b1.unpaid && b2 && b2.unpaid, 'the tick pays the printed bill, taking it off opens the bill again');
    await during('staff cancel', () => call('staff', 'POST', D(o.id, 'cancel'), { reason: 'asked' }));
    o = (await online('later')).d; made.push(o);
    await during('the guest cancels', () => call('', 'POST', `/api/orders/${o.id}/cancel`, { key: o.key }));
    o = (await online('later')).d; made.push(o);
    await during('received', () => call('staff', 'POST', D(o.id, 'accept'), { readyMin: 10 }));
    await during('a new time', () => call('staff', 'POST', D(o.id, 'time'), { readyMin: 15 }));
    await during('marked done', () => call('staff', 'PATCH', `/api/desk/orders/${o.id}`, { status: 'done' }));

    o = (await phone()).d; made.push(o);
    await during('a delivery by phone', async () => { const r = await phone(); made.push(r.d); return r; });
    await bill(o);
    await during('rider answers', () => call('rider', 'POST', R(o.id, 'eta'), { minutes: 5 }));
    await during('rider answers by phone', () => call('staff', 'POST', D(o.id, 'rider-phone'), { riderMin: 5, readyMin: 5 }));
    await during('ride started by the counter', () => call('staff', 'POST', D(o.id, 'start-ride')));
    await during('rider on the way', () => call('rider', 'POST', R(o.id, 'step'), { step: 'onway' }));
    await during('rider has arrived', () => call('rider', 'POST', R(o.id, 'arrived')));
    await during('customer not reached', () => call('rider', 'POST', R(o.id, 'unreachable'), {}));
    if (i % 3 === 0) await during('delivered, paid in cash', () => call('rider', 'POST', R(o.id, 'step'), { step: 'delivered', method: 'cash' }));
    else if (i % 3 === 1) await during('delivered on the old rider page', () => call('rider', 'POST', R(o.id, 'step'), { step: 'delivered', cash: true }));
    else { await during('delivered', () => call('rider', 'POST', R(o.id, 'step'), { step: 'delivered' })); await during('rider takes the money', () => call('rider', 'POST', R(o.id, 'collect'), { method: 'cash' })); }
    const paid = (await call('owner', 'GET', '/api/desk/bills')).d.bills.find((b) => b.orderId === o.id);
    if (i < 3) check(paid && !paid.unpaid, `the rider's cash pays the printed bill (${['staff app', 'old rider page', 'collect'][i % 3]})`);
    await during('cash received', () => call('staff', 'POST', D(o.id, 'cash-received')));
    o = (await phone()).d; made.push(o);
    await during('rider taken off', () => call('staff', 'POST', D(o.id, 'driver'), { driverId: '' }));
    await call('owner', 'PATCH', `/api/desk/orders/${o.id}`, { paid: true });
    await during('a paid order cancelled', () => call('owner', 'POST', D(o.id, 'cancel'), { reason: 'asked' }));
    await during('money given back', () => call('staff', 'POST', D(o.id, 'refund'), { how: 'refunded' }));
  }
  check(!refused.size, `every step is taken${refused.size ? `: ${[...refused].join(' | ')}` : ` (${seen.size} kinds)`}`);
  await wait(500);
  const file = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'orders.json'), 'utf8')).map((o) => o.id)); // the counter's list shows the newest 400 only
  const gone = made.filter((o) => !file.has(o.id));
  check(!gone.length && !lost.size, `${made.length} orders sent, ${gone.length} vanished${lost.size ? `, during: ${[...lost].map(([k, v]) => `${k} (${v})`).join(', ')}` : ''}`);
  const asked = made.filter((o) => o.key).slice(-60); let mute = 0;
  for (const o of asked) if ((await call('', 'GET', `/api/orders/${o.id}/status?key=${o.key}`)).s !== 200) mute += 1;
  check(!mute, `guests can follow their orders (${asked.length} asked, ${mute} not found)`);
}

(async () => {
  const at = process.env.SERVER || path.join(__dirname, '../..');
  const srv = spawn(process.execPath, [path.join(at, 'server/server.js')], { env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: PW, PORT: String(PORT), ROUTES: 'off', LAUNCH_AT: '2026-01-01T00:00:00Z' }, stdio: ['ignore', 'pipe', 'inherit'] });
  srv.stdout.resume();
  try {
    for (let i = 0; i < 60; i += 1) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { /* starting */ } await wait(250); }
    await run();
  } catch (e) { check(false, e.stack); } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
