// Checks of the supplier bills (server/owner/supplier-bills.js) with a stand-in for Claude: nothing goes out and nothing is paid.
//   node tests/ipad/supplier-bills.js                      starts its own cafe on port 3299 with new data in /tmp, checks, stops it
//   node tests/ipad/supplier-bills.js fake 9210            only the stand-in, for a cafe started with
//                                                          OWNER_CLAUDE_URL=http://localhost:9210 ANTHROPIC_API_KEY=test
//   node tests/ipad/supplier-bills.js fill http://localhost:3210   three months of made-up bills with pictures, for looking at the pages
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const M = require('../../server/owner/supplier-sums');
const { dayFrom, BS } = require('../../server/owner/supplier-read');

const PASS = 'test-pass-123';
const npDay = (back = 0) => new Date(Date.now() + 345 * 60e3 - back * 864e5).toISOString().slice(0, 10);
const wait = (n) => new Promise((ok) => setTimeout(ok, n));

/* ---------- the stand-in ---------- */
const L = (written, english, quantity, unit, price, total, more) => ({ written, english, quantity, unit, price, total, supply: '', sure: 'sure', why: '', ...more });
function answer(more = {}) {
  const [y, m, d] = (() => { const b = BS.toBS(npDay(1)); return [b.y - 2000, b.m, b.d]; })();
  return {
    is_bill: true, supplier_written: 'श्री गणेश डेरी', supplier_english: 'Shree Ganesh Dairy', supplier_phone: '057-520000', supplier_pan: '300000001', bill_number: '482', date: { written: `0${y}/${m}/${d}`, calendar: 'nepali', year: y, month: m, day: d },
    lines: [
      L('दूध', 'Milk', 20, 'लिटर', 120, 2400, { supply: 'Milk' }), L('पनिर', 'Paneer', 2, 'के.जी.', 950, 1900), L('दही', 'Curd', 5, 'kg', 160, 860, { sure: 'sure' }),
      L('मखन', 'Butter 500 g', 4, 'pkt', null, 2200, { sure: 'check', why: 'The price is smudged' }), L('चिज', 'Cheese', 1, 'kg', 1350, 1350, { sure: 'guess', why: 'The word is hard to read' }),
    ],
    discount: null, vat: null, total: 8710, paid: 'credit', unsure: [{ field: 'bill_number', why: 'The last digit could be 2 or 7' }], note: '', ...more,
  };
}
function fake(port) {
  const s = { next: null, asks: [], delay: 60 };
  s.server = http.createServer((req, res) => {
    let t = ''; req.on('data', (c) => { t += c; }); req.on('end', async () => {
      const q = JSON.parse(t || '{}'); s.asks.push(q); await wait(s.delay);
      const n = s.next || {}; s.next = null;
      if (n.status) { res.writeHead(n.status, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'no' } })); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: q.model, stop_reason: n.stop || 'end_turn', content: n.stop === 'refusal' ? [] : [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: n.text || JSON.stringify(answer(n.answer)) }], usage: { input_tokens: 4000, output_tokens: 1500 } }));
    });
  });
  return new Promise((ok) => s.server.listen(port, () => ok(s)));
}

/* ---------- a cafe of its own, and talking to it ---------- */
async function cafe(port, dir, env) {
  const p = spawn(process.execPath, [path.join(__dirname, '../../server/server.js')], { env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: PASS, PORT: String(port), LAUNCH_AT: '2020-01-01T00:00:00Z', ROUTES: 'off', ...env }, stdio: ['ignore', fs.openSync(`${dir}.log`, 'a'), fs.openSync(`${dir}.log`, 'a')] });
  for (let i = 0; i < 80; i += 1) { await wait(200); if (await fetch(`http://localhost:${port}/api/content`).then((r) => r.ok, () => false)) return p; }
  throw new Error(`the cafe did not start, see ${dir}.log`);
}
async function sign(url) {
  const head = {}; let status = 0;
  const call = async (m, p, body, type) => { const r = await fetch(url + p, { method: m, headers: { ...head, ...(body ? { 'Content-Type': type || 'application/json' } : {}) }, body: body && (type ? body : JSON.stringify(body)) }); status = r.status; return r.json().catch(() => ({})); };
  head['X-PM-Auth'] = (await call('POST', '/api/ipad/login', { password: PASS, device: 'Test iPad' })).token;
  const c = { url, head, get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}), put: (p, b) => call('PUT', p, b), patch: (p, b) => call('PATCH', p, b), del: (p) => call('DELETE', p), file: (p, b, t) => call('POST', p, b, t || 'image/jpeg'), status: () => status };
  c.bills = (p = '') => `/api/admin/supplier-bills${p}`;
  c.read = async (id, careful) => { let b = await c.post(c.bills(`/${id}/read`), { careful }); for (let i = 0; i < 60 && b.reading; i += 1) { await wait(100); b = await c.get(c.bills(`/${id}`)); } return b; };
  return c;
}

/* ---------- made-up bills that look like paper, for the pages ---------- */
async function picture(b, o = {}) {
  const sharp = require('sharp'); // eslint-disable-line global-require
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const ink = o.hand ? '#1d3f8f' : '#222'; const f = o.hand ? 'FreeSerif' : 'FreeSans'; const tilt = () => (o.hand ? ((Math.random() - 0.5) * 2).toFixed(2) : 0);
  const rows = b.lines.map((l, i) => { const y = 470 + i * 74; return `<g font-size="34" fill="${ink}" transform="rotate(${tilt()} 500 ${y})"><text x="70" y="${y}">${i + 1}</text><text x="130" y="${y}">${esc(l.written)}</text><text x="560" y="${y}">${esc(l.quantity)} ${esc(l.unit)}</text><text x="720" y="${y}">${l.price === null ? '~~' : esc(l.price)}</text><text x="940" y="${y}" text-anchor="end">${esc(l.total)}/-</text></g><line x1="50" x2="960" y1="${y + 20}" y2="${y + 20}" stroke="#b9b09a" stroke-width="1.5"/>`; }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="1500"><rect width="1100" height="1500" fill="#6d5c4b"/><g transform="rotate(${o.hand ? -1.2 : 0.4} 550 750) translate(50 50)"><rect width="1000" height="1400" fill="${o.hand ? '#f6efdc' : '#fbfaf6'}"/><g font-family="${f}"><text x="500" y="110" font-size="54" text-anchor="middle" font-weight="bold" fill="#8b2f2a">${esc(b.supplier_written)}</text><text x="500" y="160" font-size="28" text-anchor="middle" fill="#8b2f2a">Hetauda, Makawanpur   ${esc(b.supplier_phone)}</text><text x="70" y="260" font-size="32" fill="${ink}">No. ${esc(b.bill_number)}</text><text x="930" y="260" font-size="32" text-anchor="end" fill="${ink}">${esc(b.date.written)}</text><text x="70" y="320" font-size="32" fill="${ink}">Pick Me Cafe</text><g font-size="26" fill="#8b2f2a"><text x="130" y="400">Particulars</text><text x="560" y="400">Qty</text><text x="720" y="400">Rate</text><text x="940" y="400" text-anchor="end">Amount</text></g><line x1="50" x2="960" y1="415" y2="415" stroke="#8b2f2a" stroke-width="3"/>${rows}<text x="720" y="1290" font-size="36" fill="${ink}">Total</text><text x="940" y="1290" font-size="40" text-anchor="end" fill="${ink}">${esc(b.total)}/-</text></g></g></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
}

const list = [];
const ok = (what, yes, got) => { list.push(Boolean(yes)); if (!yes) console.log('FAIL', what, got === undefined ? '' : JSON.stringify(got).slice(0, 700)); };
const near = (a, b) => Math.abs(a - b) < 0.011;

function sumsTest() {
  const line = (o) => ({ id: 'l1', name: 'Milk', meaning: 'Milk', qty: 10, unit: 'litre', price: 100, total: 1000, ...o });
  ok('units', M.unitOf('Kgs.') === 'kg' && M.unitOf('K.G.') === 'kg' && M.unitOf('के.जी.') === 'kg' && M.unitOf('लिटर') === 'litre' && M.unitOf('तौला') === 'तौला' && M.turn('g', 'kg') === 0.001 && M.turn('carton', 'piece') === null);
  ok('paisa in the sum are not a difference', M.sums({ lines: [line({ total: 999.6 })], total: 1000 }).diff === 0 && M.sums({ lines: [line()], total: 1100 }).diff === 100);
  ok('a line that does not add up', M.lineOff(line({ total: 1200 })) === 1000 && M.lineOff(line()) === null && M.lineOff(line({ price: null })) === null);
  const vat = { id: 'b', status: 'saved', supplierId: 's', supplier: 'A', date: '2026-12-01', savedAt: '1', lines: [line({ supplyId: 'm', supplyName: 'Milk', supplyUnit: 'litre' })], discount: 100, vat: 117, total: 1017 };
  ok('discount and VAT are shared out over the lines', M.priceOf(vat, vat.lines[0], M.sums(vat).factor).price === 101.7);
  ok('a carton counts as what is in it', M.priceOf({ supplierId: 's' }, line({ unit: 'carton', qty: 2, total: 2400, supplyId: 'm', supplyName: 'Milk', supplyUnit: 'litre', per: 12 }), 1).price === 100);
  const later = { ...vat, id: 'c', date: '2026-12-20', discount: null, vat: null, lines: [line({ total: 1120, price: 112, supplyId: 'm', supplyName: 'Milk', supplyUnit: 'litre' })], total: 1120 };
  const t = M.things([later, vat]).get('s:m'); const mv = M.lastMove(t.rows);
  ok('the rise is found, with its day', mv && mv.now === 112 && mv.since === '2026-12-20' && mv.pct === 10.1, mv);
  ok('an older bill is not compared with a newer one', M.before(t, vat, 101.7) === null);
  const day = (year, month, d, calendar) => dayFrom({ year, month, day: d, calendar }, '2026-12-28');
  ok('Nepali and English days', day(83, 9, 13, 'nepali').day === '2026-12-28' && day(2083, 9, 13, 'nepali').sure && day(26, 12, 28, 'english').day === '2026-12-28' && !day(2026, 12, 3, 'nepali').sure && day(2083, 8, 30, 'nepali').day === '' && day(null, 8, 3, 'nepali').day === '');
}

async function serverTest() {
  const dir = `/tmp/pm-supplier-test-${Date.now()}`; fs.mkdirSync(dir); const ai = await fake(9299); const env = { OWNER_CLAUDE_URL: 'http://localhost:9299', ANTHROPIC_API_KEY: 'test' };
  let p = await cafe(3299, dir, env);
  try {
    const c = await sign('http://localhost:3299'); const P = c.bills; const today = npDay();
    const again = async (e = env, change) => { p.kill(); await wait(500); if (change) change(); p = await cafe(3299, dir, e); };
    const supply = async (n) => (await c.get('/api/desk/supplies')).items.find((i) => i.name === n);
    const spent = async () => (await c.get('/api/desk/expenses')).rows.filter((r) => !r.void);
    ok('locked without a sign-in', (await fetch(`${c.url}${P()}`)).status === 401 && (await fetch(`${c.url}${P('/setup')}`)).status === 401);
    const milk = await supply('Milk'); ok('the cafe counts milk', milk); await c.post(`/api/desk/supplies/${milk.id}/set`, { qty: 6 });

    // photo -> reading
    await c.post(P(), { id: 'billone1' }); await c.post(P(), { id: 'billone1' });
    ok('a tap sent twice makes one bill', (await c.get(P())).drafts.length === 1);
    await c.file(P('/billone1/file?fid=photo001'), Buffer.from('hello, this is not a photo')); ok('only photos and PDFs', c.status() === 400);
    const jpg = await picture(answer(), { hand: true });
    await c.file(P('/billone1/file?fid=photo001'), jpg); let b = await c.file(P('/billone1/file?fid=photo001'), jpg); ok('a photo sent twice is kept once', b.files.length === 1);
    ok('the photo is private', (await fetch(c.url + b.files[0].url)).status === 401); const pic = await fetch(c.url + b.files[0].url, { headers: c.head }); ok('the owner sees it', pic.status === 200 && pic.headers.get('content-type') === 'image/jpeg' && /private/.test(pic.headers.get('cache-control')));
    ai.delay = 600; const going = await c.post(P('/billone1/read')); ok('the reading goes on behind her', going.reading); await c.put(P('/billone1'), { note: 'x' }); ok('and nobody writes over it', c.status() === 409); ai.delay = 60;
    b = await c.read('billone1'); const q = ai.asks[0];
    ok('one question, to Sonnet, with the photo and a fixed form', ai.asks.length === 1 && /sonnet/.test(q.model) && q.messages[0].content[0].source.media_type === 'image/jpeg' && q.output_config.format.type === 'json_schema' && !q.tools, q.model);
    ok('read: supplier, day, number', b.supplier === 'Shree Ganesh Dairy' && b.date === npDay(1) && b.billNo === '482' && b.unsure.billNo, b);
    ok('read: units and matching', b.lines[0].unit === 'litre' && b.lines[0].supplyId === milk.id && b.lines[0].per === 1);
    ok('a line whose sum is wrong is marked by the server, not by Claude', b.lines[2].sure === 'check' && b.checks.lines[b.lines[2].id].made === 800, b.lines[2]);
    ok('nothing counted yet', near((await supply('Milk')).left, 6) && !(await spent()).length);

    // correcting and saving
    const lines = b.lines.map((l, i) => (i === 2 ? { ...l, price: 172, sure: 'sure' } : i === 3 ? { ...l, price: 550, sure: 'sure' } : l));
    b = await c.put(P('/billone1'), { lines }); ok('checks follow the corrections', !b.checks.lines[lines[2].id] || b.checks.lines[lines[2].id].made === undefined);
    await c.post(P('/billone1/save'), { key: 'savekey01', supplier: '' }); ok('no supplier, no saving', c.status() === 400);
    const save = { key: 'savekey01', toStock: true, toPrices: true, pay: { method: 'cash', expense: true } };
    const two = await Promise.all([c.post(P('/billone1/save'), save), c.post(P('/billone1/save'), save), c.post(P('/billone1/save'), { ...save, key: 'savekey02' })]);
    ok('three taps at once: one bill', two.every((r) => r.no === 'SB-0001'), two.map((r) => r.no || r.error)); b = two[2];
    ok('milk came once', near((await supply('Milk')).left, 26), (await supply('Milk')).left);
    let e = await spent(); ok('one cash expense', e.length === 1 && e[0].amount === 8710 && e[0].method === 'cash' && /Shree Ganesh/.test(e[0].what), e);
    ok('paid in full', b.left === 0 && b.paid === 8710 && b.ops.filter((o) => ['stock', 'expense'].includes(o.kind)).every((o) => o.state === 'done'), b.ops);
    await c.put(P('/billone1'), { total: 5 }); ok('a late automatic save changes nothing', c.status() === 409 && (await c.get(P('/billone1'))).total === 8710);

    // a correction does only the difference
    b = await c.post(P('/billone1/save'), { key: 'fixkey001', correct: true, toStock: true, lines: lines.map((l, i) => (i === 0 ? { ...l, qty: 18, total: 2160 } : l)), total: 8470 });
    ok('corrected: two litres off, the expense changed', near((await supply('Milk')).left, 24) && (e = await spent()).length === 1 && e[0].amount === 8470 && b.left === 0, [e, b.ops]);
    await c.post(P('/billone1/save'), { key: 'fixkey001', correct: true, toStock: true, total: 1 }); ok('the same correction twice is one', (await c.get(P('/billone1'))).total === 8470);
    ok('how well it was read', JSON.stringify((await c.get(P())).claude.record) === JSON.stringify({ bills: 1, lines: 5, right: 3 }), (await c.get(P())).claude.record);

    // the next bill: dearer milk, not paid yet
    ai.next = { answer: { bill_number: '510', lines: [L('दूध', 'Milk', 10, 'लिटर', 132, 1320)], total: 1320, unsure: [], supplier_english: 'Ganesh Dairy' } };
    await c.post(P(), { id: 'billtwo2' }); await c.file(P('/billtwo2/file?fid=photo002'), jpg); b = await c.read('billtwo2', true);
    ok('"more carefully" is Opus', /opus/.test(ai.asks[1].model) && ai.asks[1].output_config.effort === 'high');
    ok('the same shop by its PAN, though written in another way', b.supplier === 'Shree Ganesh Dairy');
    const seen = b.checks.lines[b.lines[0].id]; ok('milk went up by a tenth', seen.before && seen.before.pct === 10 && seen.before.was === 120 && b.lines[0].supplyId === milk.id, seen);
    b = await c.post(P('/billtwo2/save'), { key: 'savekey03', toStock: false, due: npDay(1), pay: { method: 'none' } });
    ok('not paid, late, not in the stock', b.left === 1320 && b.late && near((await supply('Milk')).left, 24) && (await spent()).length === 1, b);
    let all = await c.get(P()); ok('the list: owed, the rise, both bills', all.owed === 1320 && all.unpaid.length === 1 && all.rising === 1 && all.rows.length === 2 && all.rows.find((r) => r.id === 'billtwo2').ups === 1, all);
    ok('month total per supplier', near(all.month.suppliers.reduce((n, s) => n + s.total, 0), all.month.total) && near(all.month.total + (all.month.before ? all.month.before.total : 0), 9790), all.month);
    ok('count for the homepage', (await c.get(P('/count'))).late === 1);
    b = await c.post(P('/billtwo2/pay'), { id: 'payment01', amount: 320, method: 'cash', expense: true }); await c.post(P('/billtwo2/pay'), { id: 'payment01', amount: 320, method: 'cash', expense: true });
    ok('part paid once', (await c.get(P('/billtwo2'))).left === 1000 && (await spent()).length === 2); await c.post(P('/billtwo2/pay'), { id: 'payment02', amount: 2000, method: 'cash' }); ok('not more than is owed', c.status() === 400);
    b = await c.post(P('/billtwo2/pay'), { id: 'payment02', amount: 1000, method: 'online', expense: true }); e = await spent(); ok('the rest online', b.left === 0 && !b.late && e.length === 3 && e.some((r) => r.method === 'online' && r.amount === 1000));
    b = await c.post(P('/billtwo2/unpay'), { id: 'payment02' }); ok('taken back, its expense too', b.left === 1000 && (await spent()).length === 2);

    // prices, search, suppliers
    const things = (await c.get(P('/things'))).rows; const mk = things.find((t) => t.name === 'Milk'); ok('milk is first among the prices, rising', things[0].name === 'Milk' && mk.rising && mk.move.pct === 10 && mk.prices.join() === '120,132', mk);
    const th = await c.get(P(`/thing?key=${encodeURIComponent(mk.key)}`)); ok('its history and suppliers', th.rows.length === 2 && th.suppliers.length === 1 && near(th.year.money, 3480), th);
    ok('search finds a line in Nepali', (await c.get(P(`?q=${encodeURIComponent('पनिर')}`))).rows.length === 1 && (await c.get(P('?q=510'))).rows.length === 1 && !(await c.get(P('?q=nothing'))).rows.length);
    await c.post(P(), { id: 'billsix6', supplier: 'Ganesh Dudh', date: today, total: 100, lines: [{ name: 'Milk', qty: 1, unit: 'litre', total: 100 }] }); await c.post(P('/billsix6/save'), { key: 'savekey06', pay: { method: 'none' } });
    let shops = (await c.get(P('/suppliers'))).rows; ok('two shops', shops.length === 2 && shops[0].owed === 1000, shops);
    const dud = shops.find((s) => s.name === 'Ganesh Dudh'); const main = shops.find((s) => s !== dud); await c.patch(P(`/supplier/${dud.id}`), { name: 'Shree Ganesh Dairy' }); ok('the same name twice is refused', c.status() === 409);
    await c.post(P(`/supplier/${dud.id}/join`), { into: main.id }); shops = (await c.get(P('/suppliers'))).rows; ok('joined into one', shops.length === 1 && shops[0].count === 3 && shops[0].owed === 1100, shops);
    const one = await c.get(P(`/supplier/${main.id}`)); ok('a supplier\'s page', one.bills.length === 3 && one.months.length === 6 && one.also.includes('Ganesh Dudh'), one);
    ok('a second bill with the same number is said', (await c.post(P(), { id: 'billsev7', supplierId: main.id, billNo: '510', date: today, total: 5 })).checks.twins.length === 1);
    await c.post('/api/desk/expenses', { amount: 777, what: 'Eggs from the market', method: 'cash' }); b = await c.put(P('/billsev7'), { total: 777, billNo: '' }); ok('an expense staff already wrote is said', b.checks.spent.length === 1 && b.checks.spent[0].amount === 777, b.checks);
    ok('a day in the future is not saved', (await c.post(P('/billsev7/save'), { key: 'savekey07', date: npDay(-3), pay: { method: 'none' } })).error && c.status() === 400);

    // when Claude does not help
    await c.file(P('/billsev7/file?fid=photo007'), jpg);
    for (const [n, code] of [[{ stop: 'refusal' }, 'refused'], [{ stop: 'max_tokens' }, 'long'], [{ stop: 'schema_enforcement_failed' }, 'unclear'], [{ text: 'not json' }, 'unclear'], [{ answer: { is_bill: false, lines: [] } }, 'nobill'], [{ status: 401 }, 'off']]) { ai.next = n; b = await c.read('billsev7'); ok(`Claude: ${code}`, b.errorCode === code && b.fault && b.total === 777, [b.errorCode, b.fault]); }
    await again({ ...env, ANTHROPIC_API_KEY: '' }); b = await c.read('billsev7'); ok('no key: a sentence, and by hand it still works', b.errorCode === 'off' && !(await c.get(P())).claude.on && (await c.put(P('/billsev7'), { note: 'by hand' })).note === 'by hand', b.fault);
    await again({ ...env, OWNER_CLAUDE_MONTHLY_USD: '0' }); b = await c.read('billsev7'); ok('the limit is used up', b.errorCode === 'limit' && (await c.get(P())).claude.usedUp, b.fault);

    // the server stopped in the middle of saving: money and stock were written, the bill did not hear of it
    await again(env, () => { const f = `${dir}/supplier-bills.json`; const d = JSON.parse(fs.readFileSync(f)); const w = d.bills.find((q2) => q2.id === 'billone1'); for (const o of w.ops) if (['SB-0001-1', 'SB-0001-2'].includes(o.id)) o.state = 'doing'; delete w.pays[0].expenseId; delete w.pays[0].wrote; w.pays[0].amount = 8710; w.ops = w.ops.slice(0, 2).concat(w.ops.filter((o) => o.kind === 'price')); fs.writeFileSync(f, JSON.stringify(d)); });
    const was = [(await supply('Milk')).left, (await spent()).length]; await c.post(P('/billone1/again'));
    b = await c.get(P('/billone1')); ok('after a restart nothing is written twice', (await spent()).length === was[1] && b.ops.filter((o) => o.kind !== 'price').every((o) => o.state === 'done') && b.pays[0].inExpenses, [was, (await spent()).length, b.ops]);

    // an expense removed under Money, then the bill corrected: said, not guessed
    const ex = (await spent()).find((r) => /SB-0002-1/.test(r.note)); await c.post(`/api/admin/expenses/${ex.id}`, { remove: true, reason: 'test' }); await c.post(P('/billtwo2/unpay'), { id: 'payment01' }); ok('its expense was gone already: fine', (await c.get(P('/billtwo2'))).ops.every((o) => o.state !== 'failed'));

    // deleting and getting back
    const n0 = (await spent()).length; const left0 = (await supply('Milk')).left; await c.post(P('/billone1/delete')); ok('deleted: stock and expense go back', (await spent()).length === n0 - 1 && (await supply('Milk')).left < left0 && (await c.get(P())).deleted.length === 1);
    await c.post(P('/billone1/restore')); ok('and come again', (await spent()).length === n0 && near((await supply('Milk')).left, left0), (await supply('Milk')).left);
    await c.post(P('/billone1/delete'), { keepStock: true, keepExpense: true }); ok('deleted, but what it wrote stays', (await spent()).length === n0 && near((await supply('Milk')).left, left0));

    // with the dish costs in the same build: a litre has a new price, a carton of unknown size changes nothing
    if ((await c.get(P('/setup'))).costs) {
      const ing = async () => (await c.get('/api/admin/profit/ingredients')).rows.find((i) => i.name === 'Milk'); await c.post('/api/admin/profit/ingredients', { name: 'Milk', unit: 'litre', price: 110 });
      const cost = async (id, unit) => { const m = await supply('Milk'); await c.post(P(), { id, supplier: 'Test Dairy', date: today, total: 1400, lines: [{ name: 'Milk', qty: 1, unit, total: 1400, supplyId: m.id, supplyName: 'Milk', supplyUnit: 'litre' }] }); const r = await c.post(P(`/${id}/save`), { key: `key${id}`, toPrices: true, pay: { method: 'none' } }); return r.ops.filter((o) => o.kind === 'price'); };
      const none = await cost('billcart8', 'carton'); ok('a carton does not pass for a litre', !none.length && near((await ing()).now.price, 110), [none, await ing()]);
      const some = await cost('billlitr9', 'litre'); ok('a litre does', some.length === 1 && some[0].state === 'done' && near((await ing()).now.price, 1400), [some, await ing()]);
      await c.post(P('/billlitr9/delete'), {}); ok('bill deleted: the price before counts again', near((await ing()).now.price, 110), await ing()); await c.post(P('/billlitr9/restore')); ok('and back with it', near((await ing()).now.price, 1400), await ing());
    }

    // the app goes away the moment it has sent the bill: every step is done all the same
    { const m = await supply('Milk'); await c.post(P(), { id: 'billgone1', supplier: 'Test Dairy', date: today, total: 330, lines: [{ name: 'Milk', qty: 3, unit: 'litre', total: 330, supplyId: m.id, supplyName: 'Milk', supplyUnit: 'litre' }] });
      const body = JSON.stringify({ key: 'keygone01', toStock: true, pay: { method: 'cash' } }); const u = new URL(`${c.url}${P('/billgone1/save')}`); // eslint-disable-next-line global-require
      await new Promise((done) => { const q = require('http').request({ host: '127.0.0.1', port: u.port, path: u.pathname, method: 'POST', headers: { ...c.head, 'Content-Type': 'application/json', 'Content-Length': body.length } }); q.on('error', () => {}); q.end(body, () => setTimeout(() => { q.destroy(); done(); }, 5)); });
      await new Promise((done) => { setTimeout(done, 700); }); const g = await c.get(P('/billgone1')); ok('the app went away while saving: stock and expense are written', g.status === 'saved' && g.ops.length === 2 && g.ops.every((o) => o.state === 'done'), g.ops); }

    // its expense put right, then removed, under Money: the bill says the same (round 2, money 3)
    { const g = await c.get(P('/billgone1')); const x = (await spent()).find((r) => r.note.includes(g.no)); await c.post(`/api/admin/expenses/${x.id}`, { amount: 300, method: 'online', reason: 'typed wrong' });
      let n = await c.get(P('/billgone1')); ok('an expense changed in Money: the bill follows', n.paid === 300 && n.left === 30 && n.pays[0].method === 'online' && n.ops.some((o) => o.kind === 'money-fix'), [n.pays, n.ops]);
      await c.post(`/api/admin/expenses/${x.id}`, { remove: true, reason: 'twice' }); n = await c.get(P('/billgone1')); ok('an expense removed in Money: the bill says it is not in Money', n.pays[0].amount === 300 && !n.pays[0].inExpenses && n.ops.some((o) => o.kind === 'money-off'), [n.pays, n.ops]); }

    // backups: records come back, nothing is doubled, no picture leaves in this one
    const zip = Buffer.from(await (await fetch(`${c.url}/api/admin/backup?full=1`, { headers: c.head })).arrayBuffer());
    if (zip.slice(0, 2).toString() === 'PK') { const AdmZip = require('adm-zip'); const z = new AdmZip(zip); ok('the backup has the records', z.getEntry('supplier-bills.json')); const pics = new AdmZip(Buffer.from(await (await fetch(c.url + P('/pictures.zip'), { headers: c.head })).arrayBuffer())); ok('all photos in one file', pics.test() && pics.getEntries().some((e) => /^supplier-bills\/bill-/.test(e.entryName)) && pics.getEntry('manifest.json')); } else ok('the backup opens', false, zip.toString().slice(0, 100)); // eslint-disable-line global-require
  } finally { p.kill(); ai.server.close(); }
}

/* ---------- three months of bills for the pages ---------- */
async function fill(url) {
  const c = await sign(url); const P = c.bills; const sup = (await c.get('/api/desk/supplies')).items; const by = (n) => { const s = sup.find((i) => i.name === n); return s ? { supplyId: s.id, supplyName: s.name, supplyUnit: s.unit } : {}; };
  const shops = [
    ['Shree Ganesh Dairy', 'श्री गणेश डेरी', [['दूध', 'Milk', 20, 'litre', [112, 112, 118, 118, 126]], ['पनिर', 'Paneer', 2, 'kg', [900, 900, 900, 950, 950]], ['मखन', 'Butter', 3, 'kg', [1080, 1080, 1100, 1100, 1100]]], 14],
    ['Makawanpur Coffee Traders', 'Makawanpur Coffee Traders', [['Coffee beans, house blend', 'Coffee beans', 4, 'kg', [1950, 1950, 2100]], ['Sugar syrup 1 l', 'Sugar syrup', 6, 'bottle', [310, 310, 310]]], 28],
    ['Hetauda Fresh Vegetables', 'हेटौंडा ताजा तरकारी', [['गोलभेडा', 'Tomato', 5, 'kg', [80, 95, 60, 70]], ['प्याज', 'Onion', 6, 'kg', [75, 75, 88, 85]], ['आलु', 'Potato', 10, 'kg', [48, 48, 50, 50]]], 18],
    ['Bright Packaging', 'Bright Packaging', [['Paper cup 250 ml', 'Paper cups 250 ml', 500, 'piece', [3.4, 3.4]], ['Cake box 10 in', 'Cake box 10 inch', 40, 'piece', [42, 46]]], 40],
  ];
  let n = 0;
  for (const [name, written, things, gap] of shops) {
    const times = Math.max(...things.map((t) => t[4].length));
    for (let i = 0; i < times; i += 1) {
      const id = `fill${n}x${Date.now().toString(36)}`; const back = 2 + (times - 1 - i) * gap + n % 3; const day = npDay(back); const bs = BS.toBS(day);
      const lines = things.filter((t) => t[4][i]).map((t) => ({ name: t[0], meaning: t[1], qty: t[2], unit: t[3], price: t[4][i], total: M.r2(t[2] * t[4][i]), ...by(t[1]) })); const total = M.r2(lines.reduce((s, l) => s + l.total, 0));
      await c.post(P(), { id, supplier: name, date: day, billNo: String(400 + n * 7), lines, total });
      await c.file(P(`/${id}/file?fid=pic${n}abc`), await picture({ supplier_written: written, supplier_phone: '057-520000', bill_number: 400 + n * 7, date: { written: `${bs.y}/${bs.m}/${bs.d}` }, total, lines: lines.map((l) => ({ written: l.name, quantity: l.qty, unit: l.unit, price: l.price, total: l.total })) }, { hand: n % 2 === 0 }));
      const last = i === times - 1; const r = await c.post(P(`/${id}/save`), { key: `key${id}`, toStock: last, pay: { method: last && n % 2 ? 'none' : i % 2 ? 'cash' : 'online', expense: last }, due: last && n % 2 ? npDay(gap > 20 ? 1 : -6) : '' }); if (r.error) console.log(r.error); n += 1;
    }
  }
  console.log(`${n} bills made`);
}

const [, , what, where] = process.argv;
if (what === 'fake') fake(Number(where) || 9210).then((s) => { s.delay = 2500; console.log('stand-in for Claude on', where || 9210); });
else if (what === 'picture') picture(answer(), { hand: true }).then((b) => fs.writeFileSync(where, b));
else if (what === 'fill') fill(where).catch((e) => { console.error(e); process.exit(1); });
else { sumsTest(); serverTest().then(() => { console.log(`${list.filter(Boolean).length} of ${list.length} checks passed`); process.exit(list.every(Boolean) ? 0 : 1); }, (e) => { console.error(e); process.exit(1); }); }
