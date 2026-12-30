'use strict';
// The Pick furniture page: who may open it, how a collection comes in, what is kept: node tests/furniture/choose.js   (a throw-away data folder)
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const PORT = 3191, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-furniture-'));
let bad = 0;
const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more); };
function zip(files) { // stored, no packing
  const parts = [], dirs = []; let at = 0;
  for (const [n, d] of Object.entries(files)) {
    const name = Buffer.from(n), data = Buffer.from(d), crc = zlib.crc32 ? zlib.crc32(data) : crc32(data), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, name, data); dirs.push(c, name); at += 30 + name.length + data.length;
  }
  const d = Buffer.concat(dirs), e = Buffer.alloc(22), n = Object.keys(files).length;
  e.writeUInt32LE(0x06054b50); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, e]);
}
function crc32(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; }
const item = (id, more = {}) => ({ id, kind: 'chair', name: `Chair ${id}`, shop: 'A shop', url: 'https://example.com/x', from: 'Nepal', price: { amount: 5499, currency: 'NPR', unit: '', seen: '2026-12-30' }, w: 0.6, d: 0.6, h: 0.8, about: 'Cane.', shape: 'x.chair.tub', photos: [{ f: `${id}-1.webp`, w: 10, h: 10 }], ...more });
const set = (...items) => zip({ 'collection.json': JSON.stringify({ items }), ...Object.fromEntries(items.flatMap((i) => i.photos.map((p) => [`photos/${p.f}`, 'RIFFxxxxWEBP']))) });
(async () => {
  const start = async () => {
    const p = spawn('node', ['server/server.js'], { cwd: path.join(__dirname, '../..'), env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: 'test-pass-123', PORT: String(PORT), ROUTES: 'off' }, stdio: 'ignore' });
    for (let i = 0; i < 200; i++) { if (await fetch(B + '/privacy').then((r) => r.ok, () => false)) return p; await new Promise((r) => setTimeout(r, 100)); }
    throw new Error('The test server did not start.');
  };
  let srv = await start();
  try {
    const login = async (b) => { const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return (r.headers.get('set-cookie') || '').split(';')[0]; };
    const api = async (c, m, p, body) => { const r = await fetch(B + p, { method: m, headers: { cookie: c, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => ({})), h: r.headers }; };
    const send = async (key, buf) => { const r = await fetch(B + '/api/3d-inbox/furniture', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/zip' }, body: buf }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
    const A = await login({ password: 'test-pass-123' });
    await api(A, 'POST', '/api/admin/staff', { username: 'counter', name: 'Counter', password: 'staff-pass-1' });
    await api(A, 'POST', '/api/admin/owners', { username: 'second', name: 'Second', password: 'owner-pass-1' });
    const C = await login({ username: 'counter', password: 'staff-pass-1' }), O = await login({ username: 'second', password: 'owner-pass-1' });
    const P = '/api/admin/furniture', page = async (c) => { const r = await fetch(B + '/admin/furniture/?from=walk', { headers: { cookie: c } }); return { s: r.status, t: await r.text(), h: r.headers }; };
    ok('page and list closed to staff and visitors', (await page('')).s === 401 && (await page(C)).s === 401 && (await api('', 'GET', P)).s === 401 && (await api(C, 'GET', P)).s === 401 && (await api(C, 'PUT', `${P}/pick`, { cafe: 'walk', id: 'one', on: true })).s === 401);
    const mine = await page(A);
    ok('page opens for an owner, only its own files', mine.s === 200 && /furniture\.js/.test(mine.t) && !/<script>/.test(mine.t) && /default-src 'self'/.test(mine.h.get('content-security-policy')) && /noindex/.test(mine.h.get('x-robots-tag')));
    const none = await api(A, 'GET', P); ok('empty at first', none.s === 200 && none.j.items.length === 0 && none.j.me === 'Arpana', JSON.stringify(none.j));
    const k = await api(A, 'POST', '/api/admin/walk/key', { on: true }), key = k.j.key; ok('the sending key', !!key, JSON.stringify(k));
    ok('refused without the key', (await send('wrong', set(item('one')))).s === 401);
    ok('odd ZIPs are refused', (await Promise.all([send(key, Buffer.from('no zip')), send(key, zip({ 'x.txt': 'a' }))])).every((r) => r.s >= 400)
      && (await send(key, zip({ 'collection.json': '{"items":[]}' }))).s === 400
      && (await send(key, zip({ 'collection.json': JSON.stringify({ items: [item('one')] }) }))).s === 400
      && (await send(key, zip({ 'collection.json': JSON.stringify({ items: [item('one')] }), 'photos/one-1.webp': 'x', 'photos/run.js': 'x' }))).s === 400
      && (await send(key, set(item('one'), item('one')))).s === 400 && (await send(key, set(item('one', { kind: 'gun' })))).s === 400);
    ok('nothing left behind by them', (await api(A, 'GET', P)).j.items.length === 0 && !fs.readdirSync(path.join(dir, 'furniture')).length);
    const in1 = await send(key, set(item('one'), item('two', { url: 'javascript:alert(1)', price: null }))); ok('a collection comes in', in1.s === 200 && in1.j.items === 2, JSON.stringify(in1));
    const got = (await api(A, 'GET', P)).j, two = got.items.find((i) => i.id === 'two'); ok('it shows, unsafe links dropped, no price stays no price', got.items.length === 2 && two.url === '' && two.price === null, JSON.stringify(got));
    const pic = (c, v = got.version, f = 'one-1.webp') => fetch(`${B}${P}/photo/${v}/${f}`, { headers: { cookie: c } }).then((r) => r.status);
    ok('photos only for owners', (await pic(A)) === 200 && (await pic(C)) === 401 && (await pic('')) === 401 && (await pic(A, got.version, 'none.webp')) === 404 && (await pic(A, got.version, '..%2F..%2Fauth.json')) === 404);
    const pk = (c, cafe, id, on) => api(c, 'PUT', `${P}/pick`, { cafe, id, on });
    await pk(A, 'walk', 'one', true); await pk(A, 'new-cafe', 'two', true); await pk(A, 'walk', 'one', true);
    const a = (await api(A, 'GET', P)).j.picks; ok('each cafe has its own list, nothing twice', a.walk.length === 1 && a.walk[0].id === 'one' && a['new-cafe'].length === 1 && a['new-cafe'][0].id === 'two', JSON.stringify(a));
    const o = (await api(O, 'GET', P)).j; ok('the other owner has their own and sees the first', !o.picks.walk.length && o.me === 'Second' && o.others.length === 1 && o.others[0].picks.walk[0].id === 'one', JSON.stringify(o.others));
    ok('odd choices are refused', (await pk(A, 'garden', 'one', true)).s === 400 && (await pk(A, 'walk', 'nine', true)).s === 400 && (await pk(A, 'walk', 'one', 'yes')).s === 400);
    await send(key, set(item('two'), item('three'))); await new Promise((r) => setTimeout(r, 5));
    const b = (await api(A, 'GET', P)).j; ok('a new collection keeps the choices', b.items.length === 2 && b.version !== got.version && b.picks['new-cafe'][0].id === 'two' && (await pic(A)) === 200);
    srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await start();
    const c = (await api(await login({ password: 'test-pass-123' }), 'GET', P)).j; ok('still there after a restart', c.items.length === 2 && c.picks.walk.length === 1);
    await pk(A, 'walk', 'one', false); ok('a piece that is gone can be taken off', !(await api(A, 'GET', P)).j.picks.walk.length);
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(bad ? `${bad} failed` : 'All good.'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
