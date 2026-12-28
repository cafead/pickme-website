// Checks server/ipad.js against a running test server: node tests/ipad-server.js http://localhost:3111 test-pass-123
const [base, pass] = process.argv.slice(2);
let bad = 0; const ok = (n, v) => { if (!v) bad += 1; console.log(v ? 'ok  ' : 'FAIL', n); };
const call = async (m, p, body, token) => { const r = await fetch(base + p, { method: m, headers: { 'Content-Type': 'application/json', ...(token ? { 'X-PM-Auth': token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
(async () => {
  ok('wrong password refused', (await call('POST', '/api/ipad/login', { password: 'nope' })).s === 401);
  ok('odd password refused', (await call('POST', '/api/ipad/login', { password: { a: 1 } })).s === 401);
  const a = (await call('POST', '/api/ipad/login', { password: pass, device: "Arpana's iPad", version: '1.0' })).d;
  const b = (await call('POST', '/api/ipad/login', { password: pass, device: 'Second iPad' })).d;
  ok('signs in', a.token && a.name === 'Arpana');
  ok('lasts about 10 years', JSON.parse(Buffer.from(a.token.split('.')[0], 'base64url')).exp - Date.now() > 3600 * 864e5);
  const o = (await call('POST', '/api/admin/ipad/open', { version: '1.1' }, a.token)).d; ok('open renews the token', o.token);
  ok('no token, no entry', (await call('GET', '/api/admin/ipad/devices')).s === 401);
  const dv = (await call('GET', '/api/admin/ipad/devices', null, a.token)).d; ok('both iPads listed', dv.rows.length >= 2);
  const second = dv.rows.find((r) => r.device === 'Second iPad');
  await call('POST', `/api/admin/ipad/devices/${second.id}/out`, {}, a.token);
  ok('a signed-out iPad is refused', (await call('GET', '/api/desk/orders', null, b.token)).s === 401);
  ok('the other one goes on', (await call('GET', '/api/desk/orders', null, a.token)).s === 200);
  const hand = await fetch(`${base}/api/auth/hand?next=/admin/walk/`, { headers: { 'X-PM-Auth': a.token }, redirect: 'manual' }); ok('3D page gets the login as a cookie', /pm_auth=/.test(hand.headers.get('set-cookie') || ''));
  ok('quote of the day', (await call('GET', '/api/admin/ipad/today', null, a.token)).d.quote.text);
  const id = `n${Date.now()}aaaa`; const t = Date.now();
  let n = (await call('POST', '/api/admin/ipad/notes', { changes: [{ id, at: new Date(t).toISOString(), kind: 'task', title: 'Order milk', items: [{ id: '1', text: 'Full cream', done: false }] }] }, a.token)).d; ok('note kept', n.rows.find((r) => r.id === id).title === 'Order milk');
  n = (await call('POST', '/api/admin/ipad/notes', { changes: [{ id, at: new Date(t - 5000).toISOString(), title: 'older' }] }, a.token)).d; ok('an older change does not win', n.rows.find((r) => r.id === id).title === 'Order milk');
  { const two = `${id}-2`; const at = (x) => new Date(t + x).toISOString(); const put = (token, o) => call('POST', '/api/admin/ipad/notes', { changes: [{ id: two, title: 'Two iPads', ...o }] }, token);
    const other = (await call('POST', '/api/ipad/login', { password: pass, device: 'Third iPad' })).d.token;
    await put(a.token, { at: at(0), text: 'one' }); await put(a.token, { at: at(1000), text: 'from A', base: at(0) }); const r = (await put(other, { at: at(2000), text: 'from B', base: at(0) })).d.rows.filter((x) => x.id.startsWith(two));
    ok('two iPads change one note: both texts stay', r.length === 2 && r.some((x) => x.text === 'from A') && r.some((x) => x.text === 'from B')); }
  n = (await call('POST', '/api/admin/ipad/notes', { changes: [{ id, at: new Date(t + 5000).toISOString(), deleted: true }] }, a.token)).d; ok('deleted stays deleted', n.rows.find((r) => r.id === id).deleted);
  const rep = { kind: 'crash', text: `undefined is not a function ${t} 9800000123 a@b.com`, stack: 'at Foo (main.js:10:2)\nat Bar' };
  const c1 = (await call('POST', '/api/admin/ipad/reports', rep, a.token)).d.row; const c2 = (await call('POST', '/api/admin/ipad/reports', rep, a.token)).d.row;
  ok('same crash is one row', c1.id === c2.id && c2.count === c1.count + 1); ok('no phone or email kept', !/98000|a@b/.test(JSON.stringify(c2)));
  const fid = `f${t}aaaaaa`; const f = (await call('POST', '/api/admin/ipad/reports', { kind: 'feature', text: 'A bigger clock', id: fid }, a.token)).d; const f2 = (await call('POST', '/api/admin/ipad/reports', { kind: 'feature', text: 'A bigger clock', id: fid }, a.token)).d; ok('a wish sent twice is one', f2.again && f2.row.id === f.row.id);
  ok('answered', (await call('PATCH', `/api/admin/ipad/reports/${f.row.id}`, { status: 'planned', answer: 'Soon' }, a.token)).d.row.status === 'planned');
  const d = new Date(Date.now() + 5.75 * 3600e3).toISOString().slice(0, 10); const s = (await call('GET', `/api/admin/summary?from=${d}&to=${d}`, null, a.token)).d; ok('money by hour adds up', Math.round(s.hourTotals.reduce((x, y) => x + y, 0)) === Math.round(s.total));
  // Bookings: the owner changes the same booking, and two devices cannot undo each other.
  const far = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10); const farther = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  const table = { name: 'Test Guest', phone: '9800000001', people: 4, date: far, time: '13:00', source: 'ipad', agreed: true };
  const nb = (await call('POST', '/api/bookings', table, a.token)).d; const find = async () => (await call('GET', '/api/desk/bookings', null, a.token)).d.find((r) => r.id === nb.id);
  let bk = await find(); ok('written in by the owner: agreed, from the iPad', bk.status === 'confirmed' && bk.source === 'ipad');
  const web = (await call('POST', '/api/bookings', { ...table, name: 'Not signed in' })).d; ok('a guest cannot say it is agreed', (await call('GET', '/api/desk/bookings', null, a.token)).d.find((r) => r.id === web.id).status === 'pending');
  ok('changing needs the owner', (await call('PATCH', `/api/admin/bookings/${nb.id}`, { people: 6 })).s === 401);
  const ch = await call('PATCH', `/api/admin/bookings/${nb.id}`, { ...table, people: 6, date: farther, time: '15:00' }, a.token); bk = await find();
  ok('another day and time, the same booking', ch.s === 200 && bk.people === 6 && bk.date === farther && bk.time === '15:00' && bk.createdAt);
  ok('a past day is refused', (await call('PATCH', `/api/admin/bookings/${nb.id}`, { ...table, date: '2026-01-01' }, a.token)).s === 400);
  ok('declined on one device', (await call('PATCH', `/api/desk/bookings/${nb.id}`, { status: 'declined', from: 'confirmed' }, a.token)).s === 200);
  const late = await call('PATCH', `/api/desk/bookings/${nb.id}`, { status: 'seated', from: 'confirmed' }, a.token); ok('the other device is told, not obeyed', late.s === 409 && /already declined/.test(late.d.error));
  ok('old pages without "from" go on', (await call('PATCH', `/api/desk/bookings/${nb.id}`, { status: 'confirmed' }, a.token)).s === 200);
  console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0);
})();
