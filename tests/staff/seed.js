// Fills a TEST server with realistic data for looking at the staff app: logins, online orders in several states,
// a table order, a table call, a booking, chats, the cash drawer, an expense, a deposit, cash handed to the owner.
// Usage: node tests/staff/seed.js [http://localhost:3111] [owner password]   (never against the live site)
const B = process.argv[2] || 'http://localhost:3111';
const PW = process.argv[3] || 'test-pass-123';
if (/pickmecafe\.com\.np/.test(B)) { console.error('Not against the live site.'); process.exit(1); }
const log = (ok, what, extra) => console.log(ok ? 'ok  ' : 'FAIL', what, extra && !ok ? JSON.stringify(extra).slice(0, 200) : '');
async function call(m, p, body, tok) {
  const r = await fetch(B + p, { method: m, headers: { 'Content-Type': 'application/json', ...(tok ? { 'X-PM-Auth': tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch (e) { /* not json */ }
  return { s: r.status, j };
}
const login = async (body) => (await call('POST', '/api/auth/login', { app: true, ...body })).j.token;
(async () => {
  const A = await login({ password: PW });
  if (!A) { console.error('owner login failed'); process.exit(1); }
  for (const s of [{ name: 'Cafe Phone', username: 'cafe', password: 'pass1234', role: 'staff' }, { name: 'Niruta Thapa', username: 'niruta', password: 'pass1234', role: 'staff' }, { name: 'Pempa Rider', username: 'pempa', password: 'pass1234', role: 'driver', phone: '9800000009' }]) {
    const r = await call('POST', '/api/admin/staff', s, A); log(r.s === 200 || /already/.test(r.j.error || ''), `login ${s.username}`, r.j);
  }
  const S = await login({ username: 'niruta', password: 'pass1234' });
  const D = await login({ username: 'pempa', password: 'pass1234' });
  log(Boolean(S && D), 'staff and rider logins');
  const c = (await call('GET', '/api/content')).j;
  // The test cafe is open all day, so online orders are taken whatever time the test runs (the live cafe: 7 AM to 7 PM).
  { const n = JSON.parse(JSON.stringify(c)); n.brand.open = '00:00'; n.brand.close = '23:59'; delete n.soldOut; delete n.deliveryOff; delete n.tables;
    const r = await call('PUT', '/api/admin/content?force=1', n, A); log(r.s === 200, 'open all day', r.j); }
  const items = []; (c.menu.categories || []).forEach((g) => (g.items || []).forEach((i) => { if ((i.prices || []).length && i.show !== false) items.push(i); }));
  const line = (n, qty = 1) => ({ itemId: items[n % items.length].id, label: items[n % items.length].prices[0].label || '', qty });
  const place = async (extra) => { const r = await call('POST', '/api/orders', { name: 'Sita Gurung', phone: '9800000001', lines: [line(0), line(3, 2)], ...extra }); log(r.s === 200, `order ${extra.type}${extra.note ? ` (${extra.note})` : ''}`, r.j); return r.j.order || r.j; };
  if (process.argv.includes('--quiet')) { console.log('quiet seed: no open orders'); return; }
  // the cash drawer and the day's money
  log((await call('POST', '/api/desk/cash/open', { float: 2000 }, S)).s === 200, 'drawer open');
  log((await call('POST', '/api/desk/expenses', { amount: 160, what: 'Milk', method: 'cash' }, S)).s === 200, 'expense');
  log((await call('POST', '/api/desk/deposits', { amount: 500, ref: 'R-12' }, S)).s === 200, 'deposit');
  log((await call('POST', '/api/desk/handovers', { amount: 700, note: 'evening' }, S)).s === 200, 'handover (waiting for the owner)');
  // online orders
  const o1 = await place({ type: 'pickup', note: 'new' });
  const o2 = await place({ type: 'pickup', name: 'Ramesh Shrestha', phone: '9800000002', lines: [line(5), line(7), line(9, 3)], note: 'acknowledged' });
  if (o2.id) log((await call('POST', `/api/desk/orders/${o2.id}/accept`, { readyMin: 12 }, S)).s === 200, 'acknowledge');
  await place({ type: 'dinein', table: '3', name: '', phone: '', lines: [line(11), line(2)] });
  const area = (c.delivery && c.delivery.lat) ? c.delivery : { lat: (c.seo || {}).lat || 27.43, lng: (c.seo || {}).lng || 85.03 };
  const o4 = await place({ type: 'delivery', name: 'A customer with a rather long name, Hetauda', phone: '9800000003', address: 'Near the big pipal tree, Sigreni road, house with the blue gate, Hetauda-12', location: { lat: Number(area.lat) + 0.01, lng: Number(area.lng) + 0.01, acc: 20 }, payment: { method: 'cod' }, lines: [line(4, 2), line(6)] });
  if (o4.id) {
    log((await call('POST', `/api/desk/orders/${o4.id}/accept`, { readyMin: 15 }, S)).s === 200, 'acknowledge the delivery');
    log((await call('POST', `/api/driver/orders/${o4.id}/eta`, { minutes: 6 }, D)).s === 200, 'rider answers');
  }
  // a table order kept open at the counter
  const tab = { title: 'Table 2', kind: 'table', table: 2, lines: [0, 3, 8].map((n, k) => ({ key: `${items[n % items.length].id}|${items[n % items.length].prices[0].label || ''}`, name: items[n % items.length].name, label: items[n % items.length].prices[0].label || '', price: items[n % items.length].prices[0].price, qty: k + 1, note: '' })) };
  log((await call('PUT', '/api/desk/tabs/t_seed0001', tab, S)).s === 200, 'table order');
  log((await call('POST', '/api/table-call', { table: '4', kind: 'bill' }).catch(() => ({ s: 0 }))).s === 200, 'table call');
  const day = new Date(Date.now() + 86400e3 + 345 * 60e3).toISOString().slice(0, 10);
  const bk = await call('POST', '/api/bookings', { name: 'Anita Lama', phone: '9800000004', people: 6, date: day, time: '17:30', note: 'Birthday, a window table if possible' }); log(bk.s === 200, 'booking', bk.j);
  // chats: the team's, and a customer's about an order
  for (const [tok, text] of [[S, 'Milk is finished, I am going to buy'], [A, 'OK, take it from the drawer and add the expense'], [D, 'Back in 10 minutes']]) await call('POST', '/api/team/chat', { text }, tok);
  if (o1.id && o1.key) log((await call('POST', `/api/chat/${o1.id}`, { key: o1.key, text: 'Hello, can you make it less sweet please? And is parking available near the cafe?' })).s === 200, 'customer chat');
  log((await call('POST', '/api/chat/g-0123456789abcdef0123', { key: '0123456789abcdef0123', name: 'Bikash', phone: '9800000005', text: 'Are you open on Saturday?' })).s === 200, 'guest chat');
  console.log('seeded');
})().catch((e) => { console.error(e); process.exit(1); });
