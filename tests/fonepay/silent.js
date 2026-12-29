'use strict';
/*
 * node tests/fonepay/silent.js   (29 Dec 2026)
 * Fonepay stops answering, and answers again. Uses the stand-in tests/fake-fonepay.js behind a gate that can go silent
 * (connections open and nothing comes back). Everything runs on this computer; no real Fonepay, no money.
 */
const net = require('net'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { spawn } = require('child_process');
const root = path.join(__dirname, '..', '..');
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-fp-'));
const P = { site: 3141, fake: 3142, gate: 3143 };
let silent = false; const socks = new Set();
net.createServer((c) => { socks.add(c); c.on('error', () => {}); c.on('close', () => socks.delete(c)); if (silent) return; const u = net.connect(P.fake, '127.0.0.1'); u.on('error', () => c.destroy()); c.pipe(u).pipe(c); }).listen(P.gate);
const env = { ...process.env, DATA_DIR: D, ADMIN_PASSWORD: 'test-pass-123', PORT: String(P.site), ROUTES: 'off', FONEPAY_RETRY_MS: '2000', FONEPAY_USERNAME: 'pickme.test', FONEPAY_PASSWORD: 'secret-test', FONEPAY_TERMINAL_ID: '2222090012345678', FONEPAY_BASE_URL: `http://127.0.0.1:${P.gate}` };
const kids = []; let log = '';
const run = (...a) => { const k = spawn('node', a, { cwd: root, env }); k.stdout.on('data', (d) => { log += d; }); k.stderr.on('data', (d) => { log += d; }); kids.push(k); return k; };
const B = `http://127.0.0.1:${P.site}`; let cookie = '';
const call = async (m, u, b) => { const t = Date.now(); const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => null); return { s: r.status, j, ms: Date.now() - t, set: r.headers.get('set-cookie') }; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0; const ok = (n, v, x) => { console.log(`${v ? 'ok  ' : 'FAIL'} ${n}${v ? '' : ` ${JSON.stringify(x)}`}`); if (!v) bad += 1; };
(async () => {
  run('server/server.js'); 
  for (let i = 0; i < 60; i += 1) { try { await fetch(`${B}/api/content`); break; } catch { await wait(300); } }
  const l = await call('POST', '/api/auth/login', { role: 'admin', password: 'test-pass-123' }); cookie = String(l.set || '').split(';')[0];
  ok('owner logs in', l.s === 200, l);
  await call('POST', '/api/admin/fonepay-key', {});
  run('tests/fake-fonepay.js', String(P.fake), D); await wait(800);
  const c = (await call('GET', '/api/content')).j; const item = c.menu.categories.flatMap((g) => g.items).find((i) => i.prices && i.prices[0].price > 0 && !/cheesecake/i.test(i.name));
  const order = () => call('POST', '/api/orders', { source: 'app', type: 'delivery', name: 'Test', phone: '9800000000', address: 'Test chowk', location: { lat: c.seo.lat, lng: c.seo.lng }, when: 'later', date: new Date(Date.now() + 2 * 86400e3 + 5.75 * 3600e3).toISOString().slice(0, 10), time: '12:00', method: 'fonepayapi', lines: [{ itemId: item.id, label: item.prices[0].label || '', qty: 1 }] });
  const setup = (await call('GET', '/api/desk/bill-setup')).j;
  ok('QR with the amount is on at the counter', setup.fonepayQr === true, setup.fonepayQr);
  let a = (await call('GET', '/api/pay/fonepay/available')).j;
  ok('offered while Fonepay answers', a.customers && a.counter && a.up, a);
  const o1 = await order(); ok('order gets a QR with the amount', o1.s === 200 && o1.j.pay === 'fonepay' && o1.j.fonepay.amount === o1.j.total, o1);
  const q1 = await call('POST', '/api/desk/fonepay/start', { amount: 480, purpose: 'bill' }); ok('counter QR carries Rs 480', q1.s === 200 && q1.j.amount === 480 && q1.j.qr.includes('480.00'), q1);
  silent = true; socks.forEach((s) => s.destroy());
  const o2 = await order(); ok(`silent: a clear message, not a 502 (${o2.ms} ms)`, o2.s === 424 && /not answering/.test(o2.j.error), o2);
  const o3 = await order(); ok(`silent, known: answered at once (${o3.ms} ms)`, o3.s === 424 && o3.ms < 1500, o3);
  a = (await call('GET', '/api/pay/fonepay/available')).j; ok('silent: no longer offered', !a.customers && !a.counter && !a.up && a.setUp, a);
  const q2 = await call('POST', '/api/desk/fonepay/start', { amount: 480, purpose: 'bill' }); ok(`silent: counter goes to the printed QR at once (${q2.ms} ms)`, (q2.s === 409 || q2.s === 424) && q2.ms < 1500, q2);
  silent = false; socks.forEach((s) => s.destroy());
  for (let i = 0; i < 30; i += 1) { a = (await call('GET', '/api/pay/fonepay/available')).j; if (a.up) break; await wait(1000); }
  ok('answers again: offered again by itself', a.customers && a.counter, a);
  const o4 = await order(); ok('orders with a QR work again', o4.s === 200 && o4.j.pay === 'fonepay', o4);
  await call('PUT', '/api/admin/bill-setup', { fonepayQr: false }); kids[0].kill(); await wait(500); run('server/server.js'); await wait(2500);
  ok('switched off by the owner stays off after a restart', (await call('GET', '/api/desk/bill-setup')).j.fonepayQr === false);
  if (bad) console.log(log.slice(-3000));
  kids.forEach((k) => k.kill()); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e, log.slice(-2000)); kids.forEach((k) => k.kill()); process.exit(1); });
