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
  const total = () => id('total').innerText(); const table = async (n) => (await api('/api/desk/tabs')).find((t) => t.table === n);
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
  await part('another table in between', async () => {
    const home = async () => { await p.evaluate(() => window.PM_GO('billing', 'main', {})); await wait(900); };
    await tap('table-3'); await add('Cafe Latte, Regular', 2); await tap('discount'); await seen(p.getByText('10%', { exact: true })).click(); await fill('discount-reason', 'Regular customer'); await tap('discount-done');
    const was = await total(); await tap('save'); await home(); await tap('table-5'); await home(); await tap('table-3', 1000);
    ok('the discount is still there', (await total()) === was, [was, await total()]);
    // Fonepay has the money, the bill was not saved: opening the order again must not ask for the money a second time.
    const t = await table(3);
    await p.evaluate(([id, sum]) => { const k = 'billing:sides'; const s = JSON.parse(localStorage.getItem(k)); s[id].paidRef = { ref: 'PMTEST', total: sum }; s[id].ref = 'keptref123'; localStorage.setItem(k, JSON.stringify(s)); }, [t.id, Number(was.replace(/[^0-9.]/g, ''))]);
    await p.reload(); await wait(2500); await home(); await tap('table-5'); await home(); await tap('table-3', 1000); await tap('pay', 1200);
    ok('paid with Fonepay is remembered', await p.getByTestId('save-paid').count() > 0); await shot('fonepay-kept');
  });
};
