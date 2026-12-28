// Checks server/owner/watch.js and server/owner/sales.js on a server of its own with made-up records:  node tests/ipad/watch.js [port 3290]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const port = Number(process.argv[2] || 3290); const base = `http://localhost:${port}`; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-watch-'));
let bad = 0; const ok = (n, v, more) => { if (!v) bad += 1; console.log(v ? 'ok  ' : 'FAIL', n, !v && more !== undefined ? JSON.stringify(more).slice(0, 500) : ''); };
let child; let token = {};
const call = async (m, p, body, who = 'owner') => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token[who] ? { 'X-PM-Auth': token[who] } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
async function start() {
  child = spawn(process.execPath, [path.join(__dirname, '../../server/server.js')], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), ADMIN_PASSWORD: 'test-pass-123', ROUTES: 'off', LAUNCH_AT: '2020-01-01T00:00:00Z' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 60; i += 1) { await new Promise((r) => setTimeout(r, 200)); try { if ((await fetch(`${base}/api/content`)).ok) return () => log; } catch { /* not yet */ } }
  throw new Error(`The test server did not start:\n${log}`);
}
const stop = () => new Promise((r) => { child.once('exit', r); child.kill(); });
const file = (n) => path.join(dir, n); const read = (n) => JSON.parse(fs.readFileSync(file(n), 'utf8'));
const NP = 345 * 60e3; const today = new Date(Date.now() + NP).toISOString().slice(0, 10);
const at = (back, h, m = 0) => new Date(Date.parse(`${today}T00:00:00Z`) - back * 864e5 + h * 36e5 + m * 6e4 - NP).toISOString();
let ref = 0; const bill = (o, who) => call('POST', '/api/desk/bills', { payment: 'Cash', lines: [{ key: '', name: 'Test cake', label: '', price: 1000, qty: 1 }], ref: `watchtest${ref += 1}`, ...o }, who);

(async () => {
  let log = await start(); ok('the part is on', !/part "watch" is off/.test(log()), log());
  token.owner = (await call('POST', '/api/ipad/login', { password: 'test-pass-123' })).d.token;
  for (const n of ['maya', 'gita']) { await call('POST', '/api/admin/staff', { name: n === 'maya' ? 'Maya Rai' : 'Gita Lama', username: n, password: 'pass1234', role: 'staff' }); token[n] = (await call('POST', '/api/auth/login', { app: true, username: n, password: 'pass1234' })).d.token; }
  for (const p of ['/api/admin/watch', '/api/admin/watch/count', '/api/admin/sales', '/api/admin/sales/item?key=x']) { ok(`${p}: staff may not`, [401, 403].includes((await call('GET', p, null, 'maya')).s)); }
  ok('marks: staff may not', [401, 403].includes((await call('POST', '/api/admin/watch/seen', { ids: ['x'] }, 'maya')).s));

  // Things done through the cafe's real routes.
  const small = (await bill({ discount: { kind: 'percent', value: 5, reason: 'Regular guest' } }, 'maya')).d;
  const over = (await bill({ discount: { kind: 'percent', value: 40, reason: 'Friend' }, ownerPassword: 'test-pass-123' }, 'maya')).d;
  const ask = (await call('POST', '/api/desk/approvals', { percent: 20, amount: 200, total: 800 }, 'maya')).d; await call('POST', `/api/admin/approvals/${ask.id}`, { ok: true });
  const asked = (await bill({ discount: { kind: 'percent', value: 20, reason: 'Birthday' }, approvalId: ask.id }, 'maya')).d;
  const gone = (await bill({}, 'gita')).d; await call('POST', `/api/admin/bills/${gone.id}/cancel`, { reason: 'Typed twice' });
  const L = (n, q = 1) => ({ key: '', name: n, label: '', price: 300, qty: q });
  await call('PUT', '/api/desk/tabs/t_watch001', { title: 'Table 3', kind: 'table', table: 3, lines: [L('Momo', 3), L('Tea')] }, 'gita');
  const first = (await bill({ tabId: 't_watch001', payLater: true, table: '3', lines: [L('Momo', 3), L('Tea')] }, 'gita')).d;
  ok('taking off without a reason is refused', (await call('PUT', '/api/desk/tabs/t_watch001', { title: 'Table 3', kind: 'table', table: 3, lines: [L('Momo'), L('Tea')] }, 'gita')).d.code === 'reason');
  await call('PUT', '/api/desk/tabs/t_watch001', { title: 'Table 3', kind: 'table', table: 3, lines: [L('Momo'), L('Tea')], reason: 'Guest sent it back: too salty' }, 'gita');
  const second = (await bill({ tabId: 't_watch001', table: '3', lines: [L('Momo'), L('Tea')] }, 'gita')).d;
  await call('PUT', '/api/desk/tabs/t_watch002', { title: 'Table 4', kind: 'table', table: 4, lines: [L('Pizza', 3)] }, 'maya'); await call('DELETE', '/api/desk/tabs/t_watch002?reason=Guests%20left', null, 'maya');
  await call('POST', '/api/desk/cash/open', { float: 2000 }, 'maya');
  const ex = (await call('POST', '/api/desk/expenses', { amount: 100, what: 'Milk', method: 'cash' }, 'maya')).d.expense; await call('POST', `/api/admin/expenses/${ex.id}`, { amount: 900, reason: 'Wrong number' }); await call('POST', `/api/admin/expenses/${ex.id}`, { amount: 950, reason: 'Again' });
  const dep = (await call('POST', '/api/desk/deposits', { amount: 700 }, 'maya')).d.deposit; await call('POST', `/api/admin/deposits/${dep.id}`, { remove: true, reason: 'Never given' });
  const hand = (await call('POST', '/api/desk/handovers', { amount: 500 }, 'gita')).d.handover; await call('POST', `/api/admin/handovers/${hand.id}/received`, { amount: 300 });
  await call('POST', '/api/desk/cash/close', { counted: 10 }, 'gita');

  let w = (await call('GET', `/api/admin/watch?from=${today}&to=${today}`)).d; const find = (id) => w.rows.find((r) => r.id === id); const of = (k) => w.rows.filter((r) => r.kind === k);
  const see = (n, e, v) => ok(n, e && v(e), e || w.rows.map((r) => r.id));
  see('small discount is listed, not pushed', find(`discount:${small.id}`), (e) => !e.look && e.name === 'Maya Rai' && e.amount === 50 && e.billNo === small.no);
  see('discount above the limit is worth a look', find(`discount:${over.id}`), (e) => e.look && /password/.test(e.why.join(' ')));
  see('an approved one is not', find(`discount:${asked.id}`), (e) => !e.look && /approved/.test(e.why.join(' ')));
  see('cancelled bill: owner login did it, Gita made it', find(`cancelled:${gone.id}`), (e) => e.look && e.name === 'Owner login' && /Typed twice/.test(e.text) && /Gita Lama made/.test(e.why.join(' ')));
  see('bill changed after printing, 600 lower', find(`changed:${first.id}`), (e) => e.look && e.amount === 600 && e.billNo === second.no && e.name === 'Gita Lama');
  see('item taken off with its reason', of('off')[0], (e) => e.amount === 600 && e.name === 'Gita Lama' && /2 × Momo/.test(e.title) && /too salty/.test(e.text));
  see('deleted order', of('deleted')[0], (e) => e.amount === 900 && e.look && /Guests left/.test(e.text) && e.name === 'Maya Rai');
  see('first change of the expense, 800 more', find(`expense:${ex.id}:0`), (e) => e.amount === 800 && e.look && /Rs 100 became Rs 900/.test(e.text)); see('second change, 50 more', find(`expense:${ex.id}:1`), (e) => e.amount === 50 && !e.look);
  see('deposit removed', find(`deposit:${dep.id}:void`), (e) => e.amount === 700 && /Never given/.test(e.text)); see('less cash received than written', find(`handgot:${hand.id}`), (e) => e.amount === 200 && e.look && e.name === 'Gita Lama');
  see('evening cash short', of('cash').find((e) => /^cash-close/.test(e.id)), (e) => e.look && /short/.test(e.title) && /not who caused it/.test(e.why.join(' ')));
  ok('nobody is accused', !/steal|stole|theft|fraud|cheat|suspicious|guilty/i.test(JSON.stringify(w)));
  const maya = w.people.find((p) => p.name === 'Maya Rai'); ok('person: bills and discounts add up', maya && maya.bills === 3 && maya.off === 650, maya);
  ok('count is what is new', (await call('GET', '/api/admin/watch/count')).d.count === w.rows.filter((r) => r.look).length);

  // Seen, with a note.
  const id = `cancelled:${gone.id}`; const before = w.isNew; await call('POST', '/api/admin/watch/seen', { ids: [id], note: 'Asked Gita, all fine' });
  w = (await call('GET', `/api/admin/watch?from=${today}&to=${today}`)).d; ok('seen, with the note and one less new', find(id).seen.note === 'Asked Gita, all fine' && !find(id).isNew && w.isNew === before - 1);
  await call('POST', '/api/admin/watch/seen', { ids: [id] }); w = (await call('GET', `/api/admin/watch?from=${today}&to=${today}`)).d; ok('seen again keeps the note', find(id).seen.note === 'Asked Gita, all fine');
  ok('unknown entry refused', (await call('POST', '/api/admin/watch/seen', { ids: ['nope'] })).s === 400); ok('odd ids refused', (await call('POST', '/api/admin/watch/seen', { ids: [{ a: 1 }, '__proto__'] })).s === 400);
  ok('rule out of range refused', (await call('PUT', '/api/admin/watch/rules', { amount: 1 })).s === 400);
  await call('PUT', '/api/admin/watch/rules', { amount: 50 }); w = (await call('GET', `/api/admin/watch?from=${today}&to=${today}`)).d; ok('a lower amount makes the small discount worth a look', find(`discount:${small.id}`).look); await call('PUT', '/api/admin/watch/rules', { amount: 500 });
  const backup = Buffer.from(await (await fetch(`${base}/api/admin/backup?full=1`, { headers: { 'X-PM-Auth': token.owner } })).arrayBuffer()); const Zip = require('adm-zip'); let zipped = null; try { zipped = JSON.parse(new Zip(backup).readAsText('owner-watch.json')); } catch { /* told below */ } ok('marks are in the full backup', zipped && zipped.seen[id].note === 'Asked Gita, all fine');

  // Older days are written straight into the test server's files: a calm month, then one unusual day.
  const c = (await call('GET', '/api/content')).d; c.brand.open = '07:00'; c.brand.close = '20:00'; await call('PUT', '/api/admin/content?force=1', c); const item = c.menu.categories[0].items[0]; const key = `${item.id}|${item.prices[0].label}`;
  await stop();
  const book = read('bills.json'); let n = book.next; const old = (back, h, m, o = {}) => { const t = at(back, h, m); const line = { key, name: item.name, label: item.prices[0].label, price: 100, qty: 2 }; const b = { id: `bl_old${n}`, ref: `old${n}`, n, no: `PM-${String(n).padStart(5, '0')}`, at: t, by: 'staff:maya', byName: 'Maya Rai', lines: [line], subtotal: 200, discount: { kind: 'amount', value: 0, amount: 0, reason: '' }, total: 200, payment: 'Fonepay', customer: { name: '', pan: '', phone: '' }, table: '1', note: '', orderId: '', ...o }; n += 1; book.bills.push(b); return b; };
  const off = (a) => ({ discount: { kind: 'amount', value: a, amount: a, reason: 'Regular' }, total: 200 - a });
  for (let d = 40; d >= 6; d -= 1) { for (let k = 0; k < 6; k += 1) old(d, 9 + k, 5, k === 0 && d % 3 === 0 ? off(10) : {}); }
  for (let k = 0; k < 6; k += 1) old(4, 10 + k, 0, off(15));
  const phone = [3, 2, 1].map((d) => old(d, 12, 0, { ...off(10), customer: { name: 'Sita', pan: '', phone: '9800000001' } }));
  const late = old(3, 20, 45); const later = old(3, 23, 30); const night = old(2, 0, 40); const inside = old(3, 20, 20);
  const wheel = old(3, 13, 0, { discount: { kind: 'percent', value: 50, amount: 100, reason: "Santa's wheel 50%", wheel: 50 }, total: 100 }); const wheel2 = old(3, 14, 0, { discount: { kind: 'percent', value: 50, amount: 100, reason: "Santa's wheel 50%", wheel: 50 }, total: 100 });
  book.next = n; fs.writeFileSync(file('bills.json'), JSON.stringify(book)); fs.writeFileSync(file('spin-wheel.json'), JSON.stringify({ on: true, rules: 'discount', maxRs: 0, days: 7, spins: [{ v: 2, id: 's1', percent: 50, at: at(3, 13, 50), used: { kind: 'cafe', at: at(3, 13, 58) } }] }));
  log = await start();
  w = (await call('GET', `/api/admin/watch?from=${at(5, 12).slice(0, 10)}&to=${today}`)).d;
  see('six discounts in one day by one person', w.rows.find((r) => /^again-discount/.test(r.id) && /6 discounts/.test(r.title)), (e) => e.name === 'Maya Rai' && /about 1/.test(e.why.join(' ')) && e.look);
  see('three discounts for one phone in a week', w.rows.find((r) => /^again-phone/.test(r.id)), (e) => e.billId === phone[2].id && /9800000001/.test(e.text) && /All were given by Maya Rai/.test(e.why.join(' ')));
  see('45 minutes after closing: listed', find(`closed:${late.id}`), (e) => !e.look && /45 minutes after closing/.test(e.text)); see('three and a half hours after: worth a look', find(`closed:${later.id}`), (e) => e.look); see('after midnight counts as after closing', find(`closed:${night.id}`), (e) => /after closing/.test(e.text) && e.look); ok('20 minutes after closing is not listed', !find(`closed:${inside.id}`));
  see('wheel 50% without a spin: worth a look', find(`discount:${wheel.id}`), (e) => /No 50% spin of its own/.test(e.why.join(' ')) && e.look); see('wheel 50% with its spin: fine', find(`discount:${wheel2.id}`), (e) => !e.look);
  ok('usual is known now', w.usual && w.usual.bills >= 200 && w.usual.per100.discount > 0 && w.usual.per100.discount < w.per100.discount, w.usual); ok('the mark is still there after a restart', find(id) && find(id).seen.note === 'Asked Gita, all fine');
  ok('days add up to the list', Object.values(w.days).reduce((s, d) => s + d.n, 0) === w.total);

  // Sales: the same figures as the website's Sales page, for every range.
  for (const [a, b] of [[0, 0], [1, 1], [6, 0], [29, 0], [364, 0], [20, 11]]) {
    const f = at(a, 12).slice(0, 10); const t = at(b, 12).slice(0, 10); const s = (await call('GET', `/api/admin/sales?from=${f}&to=${t}`)).d; const o = (await call('GET', `/api/admin/summary?from=${f}&to=${t}`)).d;
    const same = ['orders', 'total', 'paid', 'average', 'cancelled', 'bookings'].filter((k) => s.now[k] !== o[k]); ok(`sales ${f} to ${t} agrees with the website`, !same.length && JSON.stringify(s.now.hours) === JSON.stringify(o.hours) && s.owed.owed === o.points.owed && s.now.points.earned === o.points.earned && s.now.points.spent === o.points.spent + 0 && o.byType.every((x) => (s.now.byType.find((y) => y.key === x.type) || {}).total === x.total) && o.byPayment.every((x) => (s.now.byPayment.find((y) => y.key === x.payment) || {}).total === x.total), { same, s: s.now, o });
    const sizes = new Map(s.items.flatMap((i) => i.sizes.map((z) => [`${i.name}${z.label ? ` (${z.label})` : ''}`, z.qty]))); ok('  best sellers agree', o.best.every((i) => sizes.get(i.name) === i.qty), o.best);
  }
  const s = (await call('GET', `/api/admin/sales?from=${at(20, 12).slice(0, 10)}&to=${at(11, 12).slice(0, 10)}`)).d; ok('compared with the 10 days before', s.was.from === at(30, 12).slice(0, 10) && s.was.orders === 60 && s.now.orders === 60 && !s.cut); ok('unsold menu items are there too', s.items.filter((i) => i.live && !i.qty).length > 20); ok('average weekday has 6 bills', s.week.orders.every((r, i) => !s.week.days[i] || Math.round(r.reduce((x, y) => x + y, 0)) === 6), s.week);
  const wk = (await call('GET', `/api/admin/sales?from=${today}&to=${today}&vs=week`)).d; ok('today against the same weekday, up to now', wk.cut && wk.was.from === at(7, 12).slice(0, 10) && wk.was.total <= wk.was.wholeTotal && wk.was.wholeTotal > 1100, wk.was);
  const it = (await call('GET', `/api/admin/sales/item?key=${encodeURIComponent(item.id)}&from=${s.from}&to=${s.to}`)).d; ok('one item: days, hours, money', it.name === item.name && it.qty === 120 && Object.keys(it.days).length === 10 && it.hours.reduce((x, y) => x + y, 0) === 120, it); ok('an item nobody knows: 404', (await call('GET', '/api/admin/sales/item?key=zzz')).s === 404);
  ok('odd dates do not break it', (await call('GET', '/api/admin/sales?from=2026-99-99&to[]=1&vs=x')).s === 200 && (await call('GET', '/api/admin/watch?from=2026-02-31&to=9999-01-01')).s === 200);
  ok('nothing went wrong on the server', !/TypeError|Unhandled/.test(log()), log().slice(-800));
  await stop(); fs.rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); if (child) child.kill(); process.exit(1); });
