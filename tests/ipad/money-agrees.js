// One figure everywhere: plays a day of money by API, corrects it, and checks after every step that Billing's totals, the day's
// summary, Sales, the website's Sales, Profit, the cash drawer and "Paid online" agree:  node tests/ipad/money-agrees.js [port 3291]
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
  const old = (await get(`/api/desk/bills?date=${today}`)).bills.find((x) => x.no === b2.no); ok('a bill cancelled once stays cancelled', old.cancelled && old.cancelled.back.how === 'cash');
  const text = String((await call('GET', '/api/desk/summary.txt')).d); ok('the text says what was given back', /Given back to customers/.test(text)); ok('no broken words in the text', !/NaN|undefined/.test(text));

  await cafe.stop(); cafe.end(); done();
})().catch((e) => { console.error(e); process.exit(1); });
