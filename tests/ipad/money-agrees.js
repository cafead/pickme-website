// One figure everywhere: plays a day of money by API, corrects it, and checks after every step that Billing's totals, the day's
// summary, Sales, the website's Sales, Profit, the cash drawer and "Paid online" agree:  node tests/ipad/money-agrees.js [port 3291]
const fs = require('fs');
const { start, ok, done } = require('./own-cafe');

(async () => {
  const cafe = await start({ port: Number(process.argv[2] || 3291) }); const { call } = cafe;
  const today = new Date(Date.now() + 345 * 60e3).toISOString().slice(0, 10);
  const get = async (p) => (await call('GET', p)).d;
  const near = (a, b) => Math.abs(a - b) < 0.005;
  // What there should be: sold (paid only), cash in the drawer, money in the bank.
  const want = { sold: 0, drawer: 1000, bank: 0 };
  const check = async (name) => {
    const [b, s, sales, web, profit, cash, bank] = await Promise.all([get(`/api/desk/bills-summary?from=${today}&to=${today}`), get('/api/desk/summary'), get(`/api/admin/sales?from=${today}&to=${today}`), get(`/api/admin/summary?from=${today}&to=${today}`), get('/api/admin/profit/report?by=day'), get('/api/desk/cash'), get('/api/desk/bank')]);
    const seen = {
      bills: b.sum.total + s.sum.noBill.total, summary: s.sum.total + s.sum.noBill.total, sales: sales.now.paid, website: web.paid, profit: profit.sums.sales - (sales.now.total - sales.now.paid),
      drawer: cash.open ? cash.open.expected : null, bank: bank.rows.reduce((n, r) => n + r.total, 0),
    };
    const right = ['bills', 'summary', 'sales', 'website', 'profit'].every((k) => near(seen[k], want.sold)) && (!cash.open || near(seen.drawer, want.drawer)) && near(seen.bank, want.bank);
    ok(name, right); if (!right) console.log('     should be', JSON.stringify(want), 'is', JSON.stringify(seen));
    return { s, cash, bank };
  };
  const move = (sold, drawer, bank) => { want.sold += sold; want.drawer += drawer; want.bank += bank; };
  let n = 0; const ref = () => `moneyagrees${n += 1}`;
  const line = (price) => [{ key: '', name: 'Test cake', label: '', price, qty: 1 }];
  const bill = async (price, more = {}) => (await call('POST', '/api/desk/bills', { payment: 'Cash', lines: line(price), ref: ref(), ...more })).d;
  const cancel = (b, back) => call('POST', `/api/admin/bills/${b.id}/cancel`, { reason: 'Made by mistake', ...(back ? { back } : {}) });
  const order = async (more = {}) => orderNow((await call('POST', '/api/desk/orders/phone', { name: 'Sita', phone: '9812345678', address: 'Test road', fee: 0, pay: 'cod', lines: line(700), ...more })).d.id);
  const orderNow = async (id) => (await get('/api/desk/orders')).find((o) => o.id === id);
  const billOf = (o, more = {}) => bill(0, { orderId: o.id, lines: o.lines.map((l) => ({ key: `${l.itemId}|${l.label || ''}`, name: l.name, label: l.label || '', price: l.price, qty: l.qty })), ...more });

  await call('POST', '/api/desk/cash/open', { float: 1000 });
  const a = await bill(500); await bill(340, { payment: 'Fonepay' }); move(840, 500, 340); await check('two bills, cash and Fonepay');

  await cancel(a, 'cash'); move(-500, -500, 0); await check('a cash bill of this drawer is given back');
  const f = await bill(250, { payment: 'Fonepay' }); await cancel(f, 'cash'); move(0, -250, 250); await check('paid online, given back in cash: the drawer has less, the bank keeps it');

  // An online order: paid in cash, its bill is wrong, a new one is made.
  let o = await order(); ok('a phone order is there', o.id && o.total > 0); const T = o.total;
  let b = await billOf(o); move(T, T, 0); await check('an order billed and paid in cash');
  await cancel(b); await check('its bill cancelled by an old page: still sold, still in the drawer');
  let v = await orderNow(o.id); ok('the order is paid and free for a new bill', v.paid && !v.billNo && v.payment.collected.method === 'cash');
  const b2 = await billOf(o, { payment: undefined }); ok('the new bill says cash, at the time it was paid', b2.payment === 'Cash' && b2.paidAt === b.at); await check('the new bill counts once');
  await cancel(b2, 'cash'); move(-T, -T, 0); await check('cancelled and given back: not sold');
  v = await orderNow(o.id); ok('the order is not paid and can get a bill', !v.paid && !v.billNo && v.back.how === 'cash');
  const b3 = await billOf(o, { payment: 'Fonepay' }); ok('paid anew', b3.no && !b3.cancelled); move(T, 0, T); await check('paid anew with Fonepay');

  // The first bill had a discount: the next one keeps what was really paid.
  o = await order(); b = await billOf(o, { discount: { kind: 'amount', value: 10, reason: 'Friend' } }); move(T - 10, T - 10, 0); await cancel(b, 'no'); b = await billOf(o, { payment: undefined });
  ok('the new bill keeps the discount', near(b.total, T - 10)); await check('a discounted order billed twice');

  // Cancelled after it was billed and paid, then refunded: by the iPad (cash), and by an old page (no way sent).
  const refund = async (id, more = {}) => { await call('POST', `/api/desk/orders/${id}/cancel`, { reason: 'asked' }); return (await call('POST', `/api/desk/orders/${id}/refund`, { how: 'refunded', ...more })).d; };
  o = await order(); b = await billOf(o); move(T, T, 0); let r = await refund(o.id, { way: 'cash' }); move(-T, -T, 0); ok('the refund names its bill', r.refund.bill === b.no && r.refund.way === 'cash'); await check('a billed order refunded in cash');
  o = await order(); b = await billOf(o, { payment: 'Fonepay' }); r = await refund(o.id); ok('an old page: back the way it was paid', r.refund.way === 'online'); await check('a billed order refunded online');
  o = await order({ pay: 'paid' }); move(T, 0, T); await check('paid before, without a bill'); r = await refund(o.id, { way: 'cash' }); move(-T, -T, 0); await check('paid with Fonepay, refunded in cash, without a bill');

  // Cancelled while its bill waits.
  o = await order(); b = await billOf(o, { payLater: true }); await call('POST', `/api/desk/orders/${o.id}/cancel`, { reason: 'asked' });
  ok('the waiting bill goes with its order', (await get(`/api/desk/bills/${b.id}`)).cancelled && (await call('POST', `/api/desk/bills/${b.id}/settle`, { payment: 'Cash' })).s === 409); const sum = await check('nothing waits and nothing counts'); ok('no bill waits', sum.s.waiting.length === 0);

  // Placed as Fonepay, paid in cash at the counter, the bill cancelled with "No": it stays cash.
  o = await order({ pay: 'paid' }); await call('PATCH', `/api/desk/orders/${o.id}`, { paid: false }); b = await billOf(o, { payment: 'Cash' }); move(T, T, 0); await check('a Fonepay order paid in cash'); await cancel(b, 'no'); await check('its bill cancelled, the money stays cash');
  b = await billOf(o, { payment: undefined }); ok('the new bill says cash', b.payment === 'Cash'); await check('and counts once');
  // Given back in cash, paid anew with Fonepay, that bill cancelled with "No": the bank still has it.
  o = await order(); await cancel(await billOf(o), 'cash'); b = await billOf(o, { payment: 'Fonepay' }); move(T, 0, T); await cancel(b, 'no'); await check('the second payment stays online without its bill'); await billOf(o, { payment: undefined });
  ok('one bill alone says delivery', (await get(`/api/desk/bills/${b.id}`)).type === 'delivery');
  o = await order(); b = await billOf(o, { discount: { kind: 'amount', value: 10, reason: 'Friend' } }); move(T - 10, T - 10, 0); await cancel(b, 'no'); ok('the reason of the discount goes on', (await billOf(o, { payment: undefined })).discount.reason === 'Friend');

  // Money kept as points, pressed on two phones at once; and points and money at once.
  const ledger = () => { try { const l = JSON.parse(fs.readFileSync(`${cafe.dir}/points.json`)); return (l.rows || l).filter((p) => p.kind === 'adjust').length; } catch (e) { return 0; } };
  const both = (id, a1, b1) => Promise.all([a1, b1].map((how) => call('POST', `/api/desk/orders/${id}/refund`, { how, way: 'cash' })));
  o = await order({ pay: 'paid' }); b = await billOf(o, { payment: undefined }); move(T, 0, T); await call('POST', `/api/desk/orders/${o.id}/cancel`, { reason: 'asked' }); let two = await both(o.id, 'credit', 'credit');
  ok('the points are given once', two.filter((x) => x.s === 200).length === 1 && ledger() === 1); await check('kept as points: the money stays');
  ok('money kept as points cannot go back as well', (await cancel(b, 'cash')).s === 409 && (await get(`/api/desk/bills/${b.id}`)).asPoints);
  o = await order({ pay: 'paid' }); await call('POST', `/api/desk/orders/${o.id}/cancel`, { reason: 'asked' }); two = await both(o.id, 'credit', 'refunded'); ok('points or money, not both', two.filter((x) => x.s === 200).length === 1 && ledger() === 2); move(0, 0, T); await check('only one of them counts');
  // "Another step" on a cancelled order whose money went back: refused for every page, and no figure moves.
  for (const how of ['refunded', 'credit']) { const z = await order({ pay: 'paid' }); await call('POST', `/api/desk/orders/${z.id}/cancel`, { reason: 'asked' }); await call('POST', `/api/desk/orders/${z.id}/refund`, { how, way: 'cash' }); const was = JSON.stringify(await get('/api/admin/summary')); for (const status of ['acknowledged', 'ready', 'done']) { const r2 = await call('PATCH', `/api/desk/orders/${z.id}`, { status }); const no = (r2.s === 409 && r2.d.error) || ''; ok(`${how}: stays cancelled (${status})`, /stays cancelled/.test(no)); } ok(`${how}: the website's figures stay`, JSON.stringify(await get('/api/admin/summary')) === was); }
  move(0, -T, 2 * T); await check('refused steps change nothing');
  // A wrong tap on Cancel, taken back before any money went: the sale stays, nobody is asked for a refund, and a late press is refused.
  o = await order({ pay: 'paid' }); b = await billOf(o, { payment: undefined }); move(T, 0, T);
  await call('POST', `/api/desk/orders/${o.id}/cancel`, { reason: 'asked' }); ok('put back', (await call('PATCH', `/api/desk/orders/${o.id}`, { status: 'ready', from: 'cancelled' })).s === 200);
  v = await orderNow(o.id); ok('the refund question is gone', v.status === 'ready' && v.paid && !v.refund); ok('a late refund is refused', (await call('POST', `/api/desk/orders/${o.id}/refund`, { how: 'refunded', way: 'cash' })).s === 409); await check('cancelled by mistake and put back');
  await call('POST', `/api/desk/orders/${o.id}/cancel`, { reason: 'asked' }); ok('cancelled for real, the question is back', (await orderNow(o.id)).refund.need);
  ok('and given back once', (await call('POST', `/api/desk/orders/${o.id}/refund`, { how: 'refunded', way: 'cash' })).s === 200); move(0, -T, 0); move(-T, 0, 0); await check('cancelled again and given back');
  const shut = await call('POST', '/api/desk/bills', { lines: b.lines, orderId: o.id, payment: 'Cash', ref: `shut${Date.now()}` }); ok('no bill for an order whose money went back', shut.s === 409 && shut.d.code === 'refund'); await check('nothing counted for it');

  // Money given back by a staff login: the day's log and Watch say it, and say it rightly, with and without a bill.
  await call('POST', '/api/admin/staff', { name: 'Niruta Rai', username: 'niruta', password: 'pass1234', role: 'staff' });
  const staff = { 'X-PM-Auth': (await call('POST', '/api/auth/login', { app: true, username: 'niruta', password: 'pass1234' })).d.token };
  const byStaff = async (id) => { await call('POST', `/api/desk/orders/${id}/cancel`, { reason: 'asked' }); return call('POST', `/api/desk/orders/${id}/refund`, { how: 'refunded', way: 'cash' }, staff); };
  o = await order({ pay: 'paid' }); b = await billOf(o, { payment: undefined }); const plainO = await order({ pay: 'paid' }); await byStaff(o.id); await byStaff(plainO.id); move(0, -2 * T, 2 * T); await check('two refunds in cash by a staff login');
  const w = (await get(`/api/admin/watch?from=${today}&to=${today}`)).rows; const e1 = w.find((x) => x.id === `cancelled:${b.id}`); const e2 = w.find((x) => x.kind === 'refund' && x.orderId === plainO.id);
  ok('Watch: the bill went with the refund, in cash', e1 && e1.name === 'Niruta Rai' && /given back in cash/.test(e1.why.join(' ')) && !/Only an owner/.test(e1.why.join(' '))); ok('Watch: the refund without a bill', e2 && e2.name === 'Niruta Rai' && e2.look && /in cash/.test(e2.title));
  ok('the day\'s log says it too', (await get('/api/desk/summary')).log.some((x) => x.kind === 'refund' && x.name === 'Niruta Rai' && x.text.includes(plainO.id)));

  // "Mark as paid" on an old page does not say how: cash, on the day it was marked, never "Online".
  o = await order(); await call('PATCH', `/api/desk/orders/${o.id}`, { paid: true }); move(T, 0, 0); await check('marked as paid, nobody said how'); ok('the summary says that there is a paid order without a bill', (await get('/api/desk/summary')).sum.noBill.count === 1);
  b = await billOf(o, { payment: undefined }); ok('its bill does not guess "Online"', b.payment === 'Cash'); move(0, T, 0); await check('its bill puts the cash into the drawer');

  // The rider's cash.
  await call('POST', '/api/admin/staff', { name: 'Ramesh', username: 'ramesh', password: 'pass1234', role: 'driver' });
  const rider = (await call('POST', '/api/auth/login', { app: true, username: 'ramesh', password: 'pass1234' })).d.token;
  o = await order(); b = await billOf(o, { payLater: true });
  ok('the rider takes the money', (await call('POST', `/api/driver/orders/${o.id}/collect`, { method: 'cash' }, { 'X-PM-Auth': rider })).s === 200); move(T, 0, 0); let m = await check('the rider has the cash');
  await call('POST', '/api/desk/driver-cash/received', { ids: [o.id] }); move(0, T, 0); m = await check('the rider handed it over'); ok('nothing came while the drawer was closed', m.cash.outside === 0);
  await cancel(b, 'cash'); move(-T, -T, 0); await check('the bill the rider collected, given back');

  // The tick "seen in the bank" covers only what was there.
  await call('POST', '/api/admin/bank-seen', { day: today, payment: 'Fonepay' }); await bill(1700, { payment: 'Fonepay' }); move(1700, 0, 1700); m = await check('more came in after the tick');
  const row = m.bank.rows.find((x) => x.payment === 'Fonepay'); ok('only the first part was seen', !row.seen && near(row.total - row.before.total, 1700));

  // After the count.
  const late = await bill(600); move(600, 600, 0); await call('POST', '/api/desk/cash/close', { counted: want.drawer });
  await cancel(late, 'cash'); move(-600, -600, 0); m = await check('a bill of the closed drawer is given back');
  ok('it comes off what is left in the cafe', near(m.cash.carry.expected, want.drawer) && near(m.s.left, want.drawer) && m.s.cash[0].billsChanged);
  await call('POST', '/api/desk/cash/open', { float: want.drawer }); ok('the next morning matches', near((await get('/api/desk/cash')).open.carry.diff, 0));
  // The lists of money movements have the same money that the drawers say was given back.
  const rows = (await get(`/api/desk/money-back?from=${today}&to=${today}`)).rows; const gave = rows.reduce((t, x) => t + x.amount, 0); const said0 = m.s.cash.reduce((t, x) => t + (x.given || 0), 0) + 600; // 600 after the count
  ok('the rows of money given back add up to the drawer', rows.length > 3 && near(gave, said0) && m.s.back.length === rows.length); if (!near(gave, said0)) console.log('     ', gave, said0);
  const old = (await get(`/api/desk/bills?date=${today}`)).bills.find((x) => x.no === b2.no); ok('a bill cancelled once stays cancelled', old.cancelled && old.cancelled.back.how === 'cash');
  const text = String((await call('GET', '/api/desk/summary.txt')).d); ok('the text says what was given back', /Given back to customers/.test(text)); ok('no broken words in the text', !/NaN|undefined/.test(text));

  // Records of the time before: a paid order tied to its cancelled bill, and a waiting bill of a cancelled order. Put right at the start, once.
  const o1 = await order(); const b1 = await billOf(o1); const o2 = await order(); const w2 = await billOf(o2, { payLater: true }); move(T, T, 0); await cafe.stop();
  const edit = (f, fn) => { const d = JSON.parse(fs.readFileSync(`${cafe.dir}/${f}`)); fn(d); fs.writeFileSync(`${cafe.dir}/${f}`, JSON.stringify(d)); };
  edit('bills.json', (d) => { d.bills.find((x) => x.id === b1.id).cancelled = { at: b1.at, by: 'owner', reason: 'old' }; });
  edit('orders.json', (d) => { delete d.find((x) => x.id === o1.id).payment.collected; d.find((x) => x.id === o2.id).status = 'cancelled'; });
  let again = await start({ port: Number(process.argv[2] || 3291), dir: cafe.dir }); move(0, -T, 0); await check('old records: the sale is back, and the open drawer does not jump up by itself');
  v = await orderNow(o1.id); ok('the order is free, paid in cash', v.paid && !v.billNo && v.payment.collected.method === 'cash'); ok('the waiting bill is gone', Boolean((await get(`/api/desk/bills/${w2.id}`)).cancelled) && (await call('POST', `/api/desk/bills/${w2.id}/settle`, { payment: 'Cash' })).s === 409);
  ok('it can get a new bill', Boolean((await billOf(o1, { payment: undefined })).no)); move(0, T, 0); await check('and counts once');
  const said = () => (fs.readFileSync(`${cafe.dir}/log.txt`, 'utf8').match(/Old bills put right: .*/g) || []); await again.stop(); again = await start({ port: Number(process.argv[2] || 3291), dir: cafe.dir });
  ok('done once, and written in the log', said().length === 1 && /1 order\(s\).* 1 waiting/.test(said()[0])); await check('the next start changes nothing'); await again.stop();

  cafe.end(); done();
})().catch((e) => { console.error(e); process.exit(1); });
