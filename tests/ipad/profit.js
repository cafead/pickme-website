// Checks Profit (server/owner/profit.js and profit-sums.js) with exact numbers.
//   node tests/ipad/profit.js                                        the sums and every route, on a made-up cafe in memory
//   node tests/ipad/profit.js http://localhost:3208 test-pass-123     also: the same sales as /api/admin/summary, day by day
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const M = require('../../server/owner/profit-sums');

let bad = 0;
const ok = (n, v, got) => { if (!v) bad += 1; console.log(v ? 'ok  ' : 'FAIL', n, v || got === undefined ? '' : JSON.stringify(got)); };
const is = (n, a, b) => ok(n, a === b, { got: a, want: b });
const near = (n, a, b) => ok(n, typeof a === 'number' && Math.abs(a - b) < 1e-9, { got: a, want: b });
const P = (from, price, amount, unit) => ({ from, price, amount, unit });

function sums() {
  const milk = { id: 'milk', prices: [P('2026-12-20', 120, 1, 'litre'), P('2026-12-01', 110, 1, 'litre')] };
  const beans = { id: 'beans', prices: [P('2026-12-01', 900, 500, 'g')] };
  const ings = new Map([['milk', milk], ['beans', beans], ['none', { id: 'none', prices: [] }]]);
  near('milk Rs 110 a litre is Rs 0.11 a ml', M.unitCost(milk, '2026-12-10'), 0.11);
  near('the new price counts from its day', M.unitCost(milk, '2026-12-20'), 0.12);
  near('the day before it does not', M.unitCost(milk, '2026-12-19'), 0.11);
  near('before the first price, the first price', M.unitCost(milk, '2026-11-01'), 0.11);
  near('10% loss: 90 ml needs 100 ml', M.withLoss(90, 10), 100);
  const latte = { makes: 1, lines: [{ ing: 'milk', qty: 180, loss: 10 }, { ing: 'beans', qty: 18, loss: 0 }] };
  near('a latte: 200 ml milk (22) + 18 g beans (32.40) = 54.40', M.recipeCost(latte, ings, '2026-12-10').cost, 54.4);
  near('one of 8 slices', M.recipeCost({ makes: 8, lines: [{ ing: 'milk', qty: 1000, loss: 0 }] }, ings, '2026-12-10').cost, 13.75);
  is('no price yet: no cost', M.recipeCost({ makes: 1, lines: [{ ing: 'none', qty: 1 }] }, ings, '2026-12-10').cost, null);
  is('60% margin on Rs 54.40 is Rs 140', M.priceFor(54.4, 60), 140);
  is('exact steps are not rounded up again: 35 at 65%', M.priceFor(35, 65), 100);
  is('Poush 2083 begins on 16 December 2026', M.monthOf('2026-12-28', 'np').from, '2026-12-16'); is('and has 30 days', M.monthOf('2026-12-28', 'np').days, 30); is('its name', M.monthOf('2026-12-28', 'np').name, 'Poush 2083');
  is('English month', M.monthOf('2026-12-28', 'en').name, 'December 2026'); is('February 2028', M.monthOf('2028-02-10', 'en').to, '2028-02-29');
  is('a week begins on Sunday', M.periodOf('2026-12-30', 'week').from, '2026-12-27');
  const rent = { per: 'month', to: '', amounts: [P('2026-12-01')].map((r) => ({ from: r.from, amount: 30000 })) };
  is('30 000 in 30 days', M.costOn(rent, '2026-12-28', 'np'), 1000);
  const all = (c, kind, day) => { const m = M.monthOf(day, kind); let t = 0; for (let i = 0; i < m.days; i += 1) t += Math.round(M.costOn(c, M.addDays(m.from, i), kind) * 100); return t / 100; };
  is('31 days together are exactly 30 000', all(rent, 'en', '2026-12-10'), 30000);
  is('29 days together are exactly 30 000', all(rent, 'np', '2027-01-20'), 30000);
  const wage = { per: 'month', to: '2026-12-25', amounts: [{ from: '2026-12-21', amount: 33000 }, { from: '2026-12-16', amount: 30000 }] };
  is('nothing before it begins', M.costOn(wage, '2026-12-15', 'np'), 0); is('before the rise', M.costOn(wage, '2026-12-20', 'np'), 1000); is('from the rise', M.costOn(wage, '2026-12-21', 'np'), 1100); is('nothing after the last day', M.costOn(wage, '2026-12-26', 'np'), 0);
  is('a cost by the day', M.costOn({ per: 'day', to: '', amounts: [{ from: '2026-12-01', amount: 150 }] }, '2026-12-28', 'np'), 150);
  // Two lattes of 200 and a cookie of 100 without a recipe, Rs 50 off, Rs 150 delivery: 450 for the dishes, 400/500 of it lattes.
  const d = M.dayFood([{ total: 600, fee: 150, lines: [{ key: 'l|', name: 'Latte', qty: 2, price: 200 }, { key: 'c|', name: 'Cookie', qty: 1, price: 100 }] }], (k) => (k === 'l|' ? 54.4 : null), 0.3, true);
  is('sales', d.sales, 600); is('the discount is shared: 360 has a recipe', d.known, 360); is('cost of two lattes', d.knownCost, 108.8); is('the other 90 at 30%', d.guessed, 27);
  is('no estimate when switched off', M.dayFood([{ total: 90, fee: 0, lines: [{ key: 'c|', name: 'C', qty: 1, price: 90 }] }], () => null, 0.3, false).guessed, 0);
}

async function routes() {
  const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-profit-'));
  class Store { constructor(name, fallback) { this.data = fallback; } get() { return this.data; } async set(v) { this.data = v; } }
  const today = new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 10); const at = (day, h = '10') => new Date(Date.parse(`${day}T${h}:00:00+05:45`)).toISOString(); const back = (n) => M.addDays(today, -n);
  const L = (key, name, label, qty, price) => ({ key, name, label, qty, price });
  const bills = [
    { id: 'b1', at: at(today), total: 600, orderId: '', delivery: { fee: 150 }, lines: [L('latte|', 'Latte', '', 2, 200), L('cookie|', 'Cookie', '', 1, 100)] },
    { id: 'b2', at: at(today), total: 200, orderId: 'o1', lines: [L('latte|', 'Latte', '', 1, 200)] },
    { id: 'b3', at: at(today), total: 999, unpaid: true, lines: [L('latte|', 'Latte', '', 5, 200)] }, { id: 'b4', at: at(today), total: 999, cancelled: {}, lines: [L('latte|', 'Latte', '', 5, 200)] },
    { id: 'b5', at: at(back(7)), paidAt: at(back(7)), total: 200, orderId: '', lines: [L('', 'latte', '', 1, 200)] },
  ];
  const orders = [{ id: 'o1', createdAt: at(today), status: 'done', total: 200, lines: [] }, { id: 'o2', createdAt: at(today), status: 'done', total: 250, deliveryFee: 50, lines: [{ itemId: 'latte', name: 'Latte', label: '', qty: 1, price: 200 }] }, { id: 'o3', createdAt: at(today), status: 'cancelled', total: 777, lines: [] }];
  const spent = [{ id: 'x1', at: at(today), amount: 500, what: 'Milk (5 litre)', method: 'cash', name: 'N' }, { id: 'x2', at: at(today), amount: 30000, what: 'Rent for Poush', method: 'online', name: 'A' }, { id: 'x3', at: at(today), amount: 80, what: 'Balloons', method: 'cash', name: 'N' }, { id: 'x4', at: at(today), amount: 9999, what: 'Wrong', method: 'cash', name: 'N', void: {} }, { id: 'x5', at: at(back(7)), amount: 60, what: 'balloons', method: 'cash', name: 'N' }, { id: 'x6', at: at(back(7)), amount: 700, what: 'Coffee machine repair', method: 'cash', name: 'N' }];
  const write = (f, v) => fs.writeFileSync(path.join(DATA_DIR, f), JSON.stringify(v));
  write('expenses.json', { rows: spent }); write('supplies.json', { items: [{ id: 'sp_milk', name: 'Milk', unit: 'litre', group: 'Milk and dairy', left: 4 }, { id: 'sp_soap', name: 'Dish soap', unit: 'bottle', group: 'Cleaning and other' }] });
  const app = express(); const day = (iso) => new Date(Date.parse(iso) + 345 * 60e3).toISOString().slice(0, 10);
  const x = { app, Store, DATA_DIR, json: express.json(), str: (v, n) => (v === undefined || v === null ? '' : String(v)).trim().slice(0, n), bad: (res, error) => res.status(400).json({ error }), admin: (q, r, next) => (q.headers.owner ? next() : r.sendStatus(401)), who: () => 'owner',
    content: { get: () => ({ menu: { categories: [{ name: 'Hot', items: [{ id: 'latte', name: 'Latte', prices: [{ label: '', price: 200 }] }, { id: 'cookie', name: 'Cookie', prices: [{ label: '', price: 100 }] }, { id: 'mocha', name: 'Mocha', prices: [{ label: 'Regular', price: 240 }, { label: 'Large', price: 290 }] }] }] } }) },
    orders: { get: () => orders }, BILLS: { book: { get: () => ({ bills }) }, counts: (b) => !b.cancelled && !b.unpaid, payDay: (b) => day(b.paidAt || b.at), feeOfBill: (b) => (b.delivery ? b.delivery.fee : 0), SETUP: () => ({ items: [{ id: 'ci_1', name: 'Candle', price: 50 }] }) } };
  const part = require('../../server/owner/profit')(x); // eslint-disable-line global-require
  const srv = app.listen(0); const base = `http://localhost:${srv.address().port}/api/admin/profit`;
  const call = async (m, p, body, who = '1') => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', ...(who ? { owner: who } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
  is('owner only', (await call('GET', '/report', null, '')).s, 401);

  let r = (await call('GET', '/report')).d;
  is('sales of today: 600 + 200 + 250, nothing twice', r.sums.sales, 1050); is('no recipe yet: the ingredients bought stand in', r.sure.bought, true); is('milk 500', r.sums.food, 500);
  is('rent and balloons are taken off while there is no monthly rent', r.sums.other, 30080);

  const add = async (b) => (await call('POST', '/ingredients', b)).d.ingredient;
  is('an ingredient needs a real price', (await call('POST', '/ingredients', { name: 'Tea', price: -2, unit: 'kg' })).s, 400); is('and a real unit', (await call('POST', '/ingredients', { name: 'Tea', price: 2, unit: 'sack' })).s, 400);
  const milk = await add({ name: 'Milk', price: 110, unit: 'litre', from: '2026-01-01' }); is('linked to the supplies by its name', milk.supplyId, 'sp_milk'); near('Rs 0.11 a ml', milk.cost, 0.11);
  is('the same name twice', (await call('POST', '/ingredients', { name: 'milk', unit: 'litre' })).s, 400);
  const beans = await add({ name: 'Coffee beans', price: 900, amount: 500, unit: 'g', from: '2026-01-01' });
  is('a recipe needs amounts', (await call('PUT', '/recipes', { key: 'latte|', lines: [{ ing: milk.id, qty: 0 }] })).s, 400); is('a dish that is not there', (await call('PUT', '/recipes', { key: 'pizza|', lines: [{ ing: milk.id, qty: 1 }] })).s, 404);
  is('recipe kept', (await call('PUT', '/recipes', { key: 'latte|', lines: [{ ing: milk.id, qty: 180, loss: 10 }, { ing: beans.id, qty: 18 }] })).s, 200);
  await call('POST', '/costs', { kind: 'rent', amount: 30000, from: back(60) }); const m = M.monthOf(today, 'np');

  r = (await call('GET', '/report')).d;
  // Dishes: 450 + 200 + 200 = 850, of it lattes 360 + 200 + 200 = 760. Four lattes at 54.40 = 217.60. Average (with the one a week ago): 272 of 960.
  is('ingredients of four lattes', r.sums.known, 217.6); near('average share', r.sure.share, 272 / 960); is('the cookie at the average', r.sums.guessed, 25.5); near('covered', r.sure.covered, 760 / 850);
  is('the paid rent is not taken off twice', r.sums.other, 80); is('milk is not taken off twice', r.spent.food, 500); is('rent of the day', r.sums.fixed, M.costOn({ per: 'month', amounts: [{ from: back(60), amount: 30000 }] }, today, 'np'));
  is('the real profit', r.sums.profit, M.paisa(1050 - 217.6 - 25.5 - r.sums.fixed - 80));
  is('a week ago: found by its name', r.before.sales, 200); is('break-even', r.even.sales, Math.ceil(r.even.fixed / (1 - 272 / 960)));
  const w = (await call('GET', '/report?by=month')).d; is('a month is exactly its days', w.sums.profit, M.paisa(w.graph.reduce((n, g) => n + g.profit, 0))); is('days not reached yet cost nothing', w.days, M.daysBetween(m.from, today) + 1);
  await call('PUT', '/settings', { estimate: false }); is('estimate off', (await call('GET', '/report')).d.sums.guessed, 0); await call('PUT', '/settings', { estimate: true });
  is('a silly margin is refused', (await call('PUT', '/settings', { target: 100 })).s, 400);

  let d = (await call('GET', '/dishes')).d; const get = (k) => d.rows.find((q) => q.key === k);
  near('cost of a latte', get('latte|').cost, 54.4); near('profit of one', get('latte|').each, 145.6); near('margin', get('latte|').margin, 72.8); is('sold', get('latte|').sold, 5); is('made in 30 days', get('latte|').made, 688); is('best sellers', d.best.join(), 'latte|,cookie|');
  is('counter-only things are there too', get('ci_1|').group, 'Only at the counter');
  is('copied to both sizes, 1.5 times', (await call('POST', '/recipes/copy', { from: 'latte|', to: ['mocha|Regular', 'mocha|Large'], scale: 1.5 })).d.count, 2);
  is('a recipe that is there is not lost by a copy', (await call('POST', '/recipes/copy', { from: 'latte|', to: ['mocha|Large'] })).d.code, 'exists');
  d = (await call('GET', '/dishes')).d; near('1.5 times the cost', get('mocha|Large').cost, 81.6);
  await call('POST', '/recipes/ready', { key: 'cookie|', price: 240, amount: 24 }); d = (await call('GET', '/dishes')).d; near('24 cookies for Rs 240 are Rs 10 each', get('cookie|').cost, 10);
  await call('POST', '/recipes/ready', { key: 'cookie|', price: 12 }); d = (await call('GET', '/dishes')).d; near('typed again, no second ingredient', get('cookie|').cost, 12); is('three ingredients', part.ingredients().length, 3);

  const li = (await call('GET', '/ingredients')).d; is('milk used: 5 lattes, 200 ml each', li.rows.find((q) => q.id === milk.id).use30.qty, 1000); is('its money', li.rows.find((q) => q.id === milk.id).use30.money, 110);
  is('used ingredients cannot be deleted', (await call('DELETE', `/ingredients/${milk.id}`)).d.code, 'used'); is('milk in kilos is refused', (await call('POST', `/ingredients/${milk.id}/price`, { price: 100, unit: 'kg' })).s, 400);

  is('there for the other parts', app.locals.ownerProfit.setPrice, part.setPrice);
  let s = await part.setPrice('sp_milk', 120, 'litre', today); is('a bill gives a new price', s.changed, true); is('it was', s.was.price, 110); is('it is', s.now.price, 120);
  is('the same price changes nothing', (await part.setPrice(milk.id, 60, '500 ml')).changed, false); is('a pack without its size is the pack from before', (await part.setPrice(beans.id, 950, 'packet')).now.amount, 500);
  is('an unknown thing', (await part.setPrice('nope', 1, 'kg')).ok, false); is('no price', (await part.setPrice(milk.id, 0, 'litre')).ok, false); is('a wrong unit', (await part.setPrice(milk.id, 100, 'kg')).ok, false);
  d = (await call('GET', '/dishes')).d; near('dearer milk and beans in the latte: 24 + 34.20', get('latte|').cost, 58.2);
  await call('DELETE', `/ingredients/${milk.id}/price/${(await call('GET', '/ingredients')).d.rows.find((q) => q.id === milk.id).prices[0].id}`); is('taken off again', part.ingredients().find((q) => q.id === milk.id).now.price, 110);

  let e = (await call('GET', '/expenses')).d; const kind = (id) => e.rows.find((q) => q.id === id).kind;
  is('milk', kind('x1'), 'food'); is('rent', kind('x2'), 'fixed'); is('balloons', kind('x3'), 'other'); is('a machine repair is not coffee', kind('x6'), 'other'); is('removed ones are out', e.rows.length, 5);
  await call('POST', '/expenses/x3', { kind: 'food', same: true }); e = (await call('GET', '/expenses')).d; is('the same for all balloons', kind('x5'), 'food'); is('sums', e.sums.food, 640);
  { // the payment of a supplier's bill: every line where it belongs
    const lines = [{ name: 'xyz', supplyId: 'sp_milk', total: 600 }, { name: 'xyz', supplyId: 'sp_soap', total: 200 }, { name: 'Paper cups', total: 200 }]; let had = lines;
    app.locals.ownerBills = { linesOf: (q) => (q.id === 'x2' ? had : null) }; let r = (await call('GET', '/expenses')).d.rows.find((q) => q.id === 'x2'); is('a bill is split by its lines', [r.kind, r.by, r.parts.food, r.parts.other].join(), 'food,bill,18000,12000');
    had = []; r = (await call('GET', '/expenses')).d.rows.find((q) => q.id === 'x2'); is('a bill with only a total is food', [r.kind, r.parts].join(), 'food,'); app.locals.ownerBills = null;
  }
  await call('POST', '/expenses/x5', { kind: 'other' }); e = (await call('GET', '/expenses')).d; is('one changed back alone', kind('x5') + kind('x3'), 'otherfood');

  const c = (await call('GET', '/costs')).d; is('cost of the month', c.month.amount, 30000); const id = c.rows[0].id;
  await call('POST', `/costs/${id}/amount`, { amount: 60000, from: today }); is('a rise from today', (await call('GET', '/costs')).d.rows[0].amount, 60000);
  await call('DELETE', `/costs/${id}/amount?from=${today}`); is('taken back', (await call('GET', '/costs')).d.rows[0].amount, 30000); is('the only amount stays', (await call('DELETE', `/costs/${id}/amount?from=${back(60)}`)).s, 400);
  is('wages need a name', (await call('POST', '/costs', { kind: 'wages', amount: 1 })).s, 400); await call('PATCH', `/costs/${id}`, { to: back(1) }); is('ended yesterday', (await call('GET', '/costs')).d.day, 0);

  const files = {}; part.addToBackup({ addFile: (n, buf) => { files[n] = JSON.parse(buf); } }); const app2 = express(); const again = require('../../server/owner/profit')({ ...x, app: app2 }); // eslint-disable-line global-require
  is('recipes come back from a backup', (await again.restoreFromBackup((n) => files[n])).recipes, 4); is('and the ingredients', again.ingredients().length, 3); is('twice adds nothing', (await again.restoreFromBackup((n) => files[n])).recipes, undefined);
  srv.close(); fs.rmSync(DATA_DIR, { recursive: true });
}

async function live(base, password) {
  const call = async (p, body, t) => (await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-PM-Auth': t || '' }, body: body && JSON.stringify(body) })).json();
  const t = (await call('/api/ipad/login', { password, device: 'Test' })).token; const today = new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 10);
  for (const n of [0, 1, 6, 13]) { const d = M.addDays(today, -n); is(`sales of ${d} as in Sales`, (await call(`/api/admin/profit/report?at=${d}`, null, t)).sums.sales, M.paisa((await call(`/api/admin/summary?from=${d}&to=${d}`, null, t)).total)); }
}
(async () => { sums(); await routes(); if (process.argv[2]) await live(process.argv[2], process.argv[3]); console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0); })();
