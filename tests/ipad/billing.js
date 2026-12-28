// Billing in the iPad app, tapped through in a browser and checked on the test cafe's server.
//   sh tests/ipad/start.sh 3202 && sh tests/ipad/build.sh 4202 3202
//   CAFE=http://localhost:3202 node tests/ipad/look.js /tmp/shots billing --url=http://localhost:4202 --do=tests/ipad/billing.js
// Use a fresh test cafe: bills and orders stay in it. The 409s it lists belong to it: the server asks why an item is taken off, or says that
// another device was first.
const CAFE = process.env.CAFE || 'http://localhost:3111';
let token = '';
const api = async (path, method = 'GET', body) => { const r = await fetch(CAFE + path, { method, headers: { 'X-PM-Auth': token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return r.json().catch(() => ({})); };

module.exports = async (p, shot) => {
  token = (await api('/api/auth/login', 'POST', { username: '', password: 'test-pass-123', app: true })).token;
  const seen = (loc) => loc.locator('visible=true').last(); const id = (x) => seen(p.getByTestId(x)); const wait = (n) => p.waitForTimeout(n);
  const tap = async (x, n = 700) => { await id(x).click({ timeout: 6000 }); await wait(n); };
  const press = async (name, n = 700) => { await seen(p.getByRole('button', { name })).click({ timeout: 6000 }); await wait(n); };
  const fill = async (x, v) => { await id(x).fill(v); await wait(150); };
  const add = async (name, n = 1) => { for (let i = 0; i < n; i += 1) await press(new RegExp(`^Add ${name}`), 120); };
  const total = async () => (await id('total').innerText()).replace(/\u00a0/g, ' '); const table = async (n) => (await api('/api/desk/tabs')).find((t) => t.table === n);
  const lastBill = async () => (await api('/api/desk/bills')).bills[0];
  const ok = (what, good, more) => console.log(`${good ? 'ok  ' : 'FAIL'} ${what}${good ? '' : ` ${JSON.stringify(more)}`}`);
  const part = async (name, run) => { try { await run(); } catch (e) { ok(name, false, String(e).slice(0, 200)); await shot(`fail-${name.replace(/\W+/g, '-')}`); await p.evaluate(() => window.PM_GO('billing', 'main', {})); await wait(800); } };

  await part('table order', async () => {
    await tap('table-3'); await add('Cafe Latte, Regular', 2); await add('Espresso, Double'); ok('sum', (await total()) === 'Rs 540', await total());
    await tap('save'); ok('saved', (await table(3)).lines.length === 2);
    // An extra goes into the item's name once, however often the line is opened.
    for (const what of ['Less sugar', 'No sugar']) { await press(/^Cafe Latte.*note, extras/); await seen(p.getByText(what, { exact: true })).click(); await fill('line-note', 'Hot'); await tap('line-save'); } // eslint-disable-line no-await-in-loop
    await tap('save'); const l = (await table(3)).lines.find((x) => x.note === 'Hot'); ok('extras and note', l && (l.name.match(/Less sugar/g) || []).length === 1, l);
    await press(/^One less Espresso/); await tap('save'); await press('Tapped by mistake', 900); ok('taken off with a reason', (await table(3)).lines.length === 1);
    await tap('move'); await tap('move-4', 1000); ok('moved', !(await table(3)) && Boolean(await table(4)));
    await tap('print-bill', 1500); ok('bill before the payment', Boolean((await table(4)).bill)); await tap('receipt-pay'); await tap('way-Cash'); await tap('cash-500'); await tap('paid', 1500);
    const b = await lastBill(); ok('paid with change', !b.unpaid && b.received === 500 && b.change === 500 - b.total && !(await table(4)), b); await tap('receipt-done');
  });
  await part('takeaway', async () => {
    await tap('new-takeaway'); await add('Coconut Cream Cake, 1 Pound'); await tap('customer'); await fill('phone', '9800000123'); await fill('pan', '123456789'); await tap('customer-done');
    await tap('discount'); await seen(p.getByText('10%', { exact: true })).click(); await fill('discount-reason', 'Regular customer'); await tap('discount-done'); ok('10% off', (await total()) === 'Rs 1,530', await total());
    await tap('pay'); await tap('way-Card'); await tap('paid', 1500); const b = await lastBill(); ok('card bill', b.total === 1530 && b.payment === 'Card' && b.customer.pan === '123456789' && b.points.earned > 0, b); await tap('receipt-done');
  });
  await part('delivery by phone', async () => {
    await tap('new-delivery'); await fill('del-name', 'Test Guest'); await fill('del-phone', '9841234567'); await fill('del-address', 'Bus park'); await press('Choose the items', 900); await add('Espresso, Single');
    await tap('send', 1500); const o = (await api('/api/desk/orders')).find((x) => x.name === 'Test Guest'); ok('order for the rider', o && o.source === 'phone' && o.type === 'delivery', o); await tap('sheet-close');
  });
  await part('two devices', async () => {
    await tap('table-5'); await add('Cafe Latte, Regular'); await tap('save'); let t = await table(5); await add('Espresso, Double');
    await api(`/api/desk/tabs/${t.id}`, 'PUT', { ...t, base: t.at, lines: [...t.lines, { key: '', name: 'Water', label: '', price: 30, qty: 1 }] });
    await tap('save', 1500); t = await table(5); ok('both changes are kept', t.lines.length === 3, t.lines);
    await add('Espresso, Double'); await api('/api/desk/bills', 'POST', { ref: `other${Date.now()}`, lines: t.lines, payment: 'Cash', tabId: t.id, table: '5', customer: {}, discount: { kind: 'amount', value: 0 } });
    await tap('save', 1200); await press('Make a new order with them', 1500); ok('paid elsewhere: the added item gets its own order', (await table(5)).lines.length === 1, await table(5));
  });
  const home = async () => { await p.evaluate(() => window.PM_GO('billing', 'main', {})); await wait(900); };
  await part('another table in between', async () => {
    await home();
    await tap('table-3'); await add('Cafe Latte, Regular', 2); await tap('discount'); await seen(p.getByText('10%', { exact: true })).click(); await fill('discount-reason', 'Regular customer'); await tap('discount-done');
    const was = await total(); await tap('save'); await home(); await tap('table-5'); await home(); await tap('table-3', 1000);
    ok('the discount is still there', (await total()) === was, [was, await total()]);
    // Fonepay has the money, the bill was not saved: opening the order again must not ask for the money a second time.
    const t = await table(3);
    await p.evaluate(([id, sum]) => { const k = 'billing:sides'; const s = JSON.parse(localStorage.getItem(k)); s[id].paidRef = { ref: 'PMTEST', total: sum }; s[id].ref = 'keptref123'; localStorage.setItem(k, JSON.stringify(s)); }, [t.id, Number(was.replace(/[^0-9.]/g, ''))]);
    await p.reload(); await wait(2500); await home(); await tap('table-5'); await home(); await tap('table-3', 1000); await tap('pay', 1200);
    ok('paid with Fonepay is remembered', await p.getByTestId('save-paid').count() > 0); await shot('fonepay-kept');
  });
  // The four that could cost money.
  const discount = async (v) => { await tap('discount'); await seen(p.getByRole('button', { name: 'Rupees off' }).or(p.getByRole('tab', { name: 'Rupees off' }))).click(); await fill('discount-value', v); await tap('discount-done'); };
  const bills = async () => (await api('/api/desk/bills')).bills;
  await part('discount after printing', async () => {
    await home(); await tap('table-1'); await add('Cafe Latte, Regular', 2); await tap('save'); await tap('print-bill', 1500); const old = (await table(1)).bill;
    await home(); await tap('table-1'); await discount('40'); const want = await total(); await tap('pay', 1200);
    ok('the payment asks for the new total', (await id('pay-total').innerText()).replace(/\u00a0/g, ' ') === want, want); await tap('way-Cash'); await tap('cash-exact'); await tap('paid', 1500);
    const b = await lastBill(); ok('a new bill replaces the printed one', b.total === old.total - 40 && b.replaces === old.no && !b.unpaid && !(await table(1)), b); await tap('receipt-done');
  });
  await part('points under the least', async () => {
    await api('/api/admin/points', 'POST', { phone: '9800000123', amount: 200, points: 200, note: 'Test', reason: 'Test' }); await home(); await tap('new-takeaway'); await add('Espresso, Double'); const was = await total(); await tap('customer'); await fill('phone', '9800000123'); await wait(900); await fill('use-points', '10'); await wait(300);
    ok('Done waits', await id('customer-done').isDisabled()); await tap('sheet-close'); ok('no points are taken off', (await total()) === was, await total()); await tap('pay');
    ok('no payment with them', await p.getByTestId('pay-total').count() === 0); await fill('use-points', ''); await tap('customer-done'); await tap('clear'); await home();
  });
  await part('a save without an answer', async () => {
    const n = (await bills()).length; await tap('new-takeaway'); await add('Espresso, Double'); await tap('pay'); await tap('way-Cash'); await tap('cash-exact');
    let off = true; const cut = async (r) => { if (off && r.request().method() === 'POST') await r.fetch(); if (off) await r.abort(); else await r.continue(); };
    await p.route(/api\/desk\/bills/, cut); await tap('paid', 1500); await seen(p.getByTestId('screen-back').or(p.getByRole('button', { name: /^Back/ }))).click(); await wait(800);
    await add('Espresso, Single'); await shot('no-answer'); off = false; await wait(7000); await p.unroute(/api\/desk\/bills/, cut);
    const list = await bills(); ok('one bill, of what was paid', list.length === n + 1 && list[0].lines.length === 1 && list[0].lines[0].qty === 1, list.slice(0, 2)); await tap('receipt-done');
    await tap('go-on'); ok('what was added later is still open', (await p.getByText('Espresso', { exact: true }).count()) > 0 && (await total()) !== 'Rs 0', await total()); await tap('clear'); await home();
  });
  await part('a discount on an online order', async () => {
    const o = (await api('/api/desk/orders')).find((x) => !x.paid && !x.billNo && x.status !== 'cancelled'); await p.route(/api\/desk\/orders$/, async (r) => { const res = await r.fetch(); const list = await res.json(); await r.fulfill({ response: res, json: list.map((x) => (x.id === o.id ? { ...x, points: { used: 50, value: 50 } } : x)) }); });
    await wait(11000); await tap(`bill-${o.id}`, 1500); const was = Number((await total()).replace(/[^\d.]/g, '')); await discount('30'); ok('her discount is added to the points', Number((await total()).replace(/[^\d.]/g, '')) === was - 30, [was, await total()]);
    await shot('order-discount'); await tap('pay'); await tap('way-Cash'); await tap('cash-exact'); await tap('paid', 1500); const b = await lastBill();
    ok('the bill has both', b.total === was - 30 && b.discount.amount === 80 && b.discount.reason === 'Pick Me points + Discount', b.discount); await p.unroute(/api\/desk\/orders$/); await tap('receipt-done');
  });
  // 28 Dec 2026: the second round of checks.
  const line = (name, price, qty, key = '') => ({ key, name, label: '', price, qty });
  const ride = async (name) => { const r = await api('/api/desk/orders/phone', 'POST', { name, phone: '9841000000', address: 'Bus park', fee: 150, pay: 'cod', lines: [line('Momo', 200, 2)] }); return r.id; };
  const orderOf = async (i) => (await api('/api/desk/orders')).find((x) => x.id === i);
  const waiting = (i, off) => api('/api/desk/bills', 'POST', { ref: `wait${Date.now()}`, orderId: i, payLater: true, lines: [line('Momo', 200, 2), line('Delivery charge', 150, 1)], customer: {}, discount: { kind: 'amount', value: off, reason: 'late' } });
  await part('one sum for a bill and its order', async () => {
    const i = await ride('Sum Test'); let b = await waiting(i, 40); ok('the order comes to what its bill says', b.total === 510 && (await orderOf(i)).total === 510, b.total);
    await api(`/api/admin/bills/${b.id}/cancel`, 'POST', { reason: 'Test' }); let o = await orderOf(i); ok('cancelled before it was paid: the order can get another bill', !o.billNo && o.total === 550, [o.billNo, o.total]);
    b = await waiting(i, 40); await p.evaluate((x) => window.PM_GO('orders', 'order', { id: x }), i); await wait(2500); await tap('toggle-paid', 1500); await shot('mark-paid');
    await tap('pay-Cash'); await tap('pay-done', 2000); b = await api(`/api/desk/bills/${b.id}`); o = await orderOf(i); ok('"Mark as paid" pays the bill too', !b.unpaid && b.payment === 'Cash' && o.paid, [b.unpaid, o.paid]);
    await api('/api/desk/stock', 'POST', { key: 'x_test|', left: 10 }); const left = async () => (await api('/api/desk/bill-setup')).stock['x_test|'];
    const t = await api('/api/desk/tabs/t_stocktest00001', 'PUT', { title: 'Tea', kind: 'tab', lines: [line('Tea', 50, 2, 'x_test|')] }); b = await api('/api/desk/bills', 'POST', { ref: `st${Date.now()}`, payLater: true, tabId: t.id, tabAt: t.at, lines: t.lines, customer: {}, discount: { kind: 'amount', value: 0 } });
    const one = await left(); await api(`/api/admin/bills/${b.id}/cancel`, 'POST', { reason: 'Test' }); ok('stock comes back with it', one === 8 && (await left()) === 10, [one, await left()]); await api(`/api/desk/tabs/${t.id}?reason=Test`, 'DELETE');
  });
  await part('what is typed wrong', async () => {
    await home(); await tap('new-takeaway'); await add('Cafe Latte, Regular', 2); const was = await total();
    await tap('discount'); await fill('discount-reason', 'Nothing given'); await fill('discount-value', '1.2.3'); ok('no such number', await id('discount-done').isDisabled()); await fill('discount-value', ''); await tap('discount-done');
    ok('no reason without a discount', await p.getByText('Nothing given').count() === 0 && (await total()) === was);
    await tap('customer'); await fill('phone', '98412'); ok('a short phone number', await id('customer-done').isDisabled()); await fill('phone', '9800000123'); await wait(800); await fill('use-points', '60'); await tap('customer-done');
    await discount('300'); await shot('points-small'); ok('fewer points than allowed are not used', await p.getByTestId('points-small').count() > 0, await total()); await tap('clear'); await home();
  });
  await part('a bill made elsewhere a moment ago', async () => {
    const i = await ride('Race Test'); await p.evaluate((x) => window.PM_GO('billing', 'order', { id: x }), i); await wait(3000); await tap('pay', 1200); await shot('pay-start'); await tap('way-Cash');
    const b = await waiting(i, 0); await tap('cash-exact'); await tap('paid', 2500); await tap('way-Cash'); await tap('cash-exact'); await tap('paid', 2000); const n = await api(`/api/desk/bills/${b.id}`);
    ok('that bill is paid, not a second one', !n.unpaid && n.payment === 'Cash' && (await orderOf(i)).billNo === b.no, n.no); await tap('receipt-done');
  });
  await part('paid now, collected later', async () => {
    await home(); await api('/api/desk/tabs/t_paidlater000001', 'PUT', { title: 'Takeaway 16:00 Maya', kind: 'later', schedule: { date: new Date(Date.now() + 86400e3).toISOString().slice(0, 10), time: '16:00' }, name: 'Maya', phone: '9800000124', paid: 'PM-00001', lines: [line('Cake', 900, 1)] });
    await wait(7000); await tap('tab-t_paidlater000001', 1200); await shot('paid-later'); ok('nothing can be changed on it', await p.getByRole('button', { name: /^Add |^One more Cake/ }).count() === 0 && await id('collected').count() > 0);
    await seen(p.getByRole('button', { name: 'New order for more' })).click(); await wait(1200); ok('more goes on a new order', (await total()) === 'Rs 0' && await p.getByText('9800000124').count() > 0, await total()); await home();
  });
};
