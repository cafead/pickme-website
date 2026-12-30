'use strict';
// What an owner changes in the 3D cafes is kept: node tests/walk/design.js   (a throw-away data folder)
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const PORT = 3189, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-design-'));
let bad = 0;
const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more); };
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
    const A = await login({ password: 'test-pass-123' });
    await api(A, 'POST', '/api/admin/staff', { username: 'counter', name: 'Counter', password: 'staff-pass-1' });
    await api(A, 'POST', '/api/admin/owners', { username: 'second', name: 'Second', password: 'owner-pass-1' });
    const C = await login({ username: 'counter', password: 'staff-pass-1' }), O = await login({ username: 'second', password: 'owner-pass-1' });
    const W = '/api/admin/walk/design', N = '/api/admin/new-cafe/design', chairs = JSON.stringify({ v: 1, i: [['chair', '3', 'oak']] });
    ok('closed to staff and visitors', (await api(C, 'GET', W)).s === 401 && (await api('', 'GET', N)).s === 401 && (await api(C, 'PUT', W, { keys: { choices: chairs } })).s === 401);
    const first = await api(A, 'GET', W);
    ok('empty at first, never kept by a browser', first.s === 200 && first.j.rev === 0 && !Object.keys(first.j.keys).length && /no-store/.test(first.h.get('cache-control')), JSON.stringify(first.j));
    const put = await api(A, 'PUT', W, { keys: { choices: chairs, lights: '{"off":[4]}' } });
    ok('a change is kept', put.s === 200 && put.j.rev === 1 && (await api(A, 'GET', W)).j.keys.choices === chairs, JSON.stringify(put.j));
    await api(A, 'PUT', W, { keys: { lights: '' } });
    const now = (await api(A, 'GET', W)).j;
    ok('one part changes, the others stay', now.rev === 2 && now.keys.choices === chairs && !('lights' in now.keys), JSON.stringify(now));
    ok('the other cafe has its own', (await api(A, 'GET', N)).j.rev === 0);
    const other = await api(O, 'GET', W);
    ok('the other owner has their own', other.s === 200 && other.j.rev === 0 && other.j.who !== now.who, JSON.stringify(other));
    ok('odd things are refused', (await api(A, 'PUT', W, { keys: { choices: 'not json' } })).s === 400 && (await api(A, 'PUT', W, { keys: { choices: { a: 1 } } })).s === 400 && (await api(A, 'PUT', W, {})).s === 400
      && (await api(A, 'PUT', W, { keys: { choices: `"${'x'.repeat(400000)}"` } })).s === 413);
    await api(A, 'PUT', W, { keys: { evil: '{"a":1}' } });
    ok('only the known parts are kept', !('evil' in (await api(A, 'GET', W)).j.keys));
    srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await start();
    ok('still there after a restart', (await api(await login({ password: 'test-pass-123' }), 'GET', W)).j.keys.choices === chairs);
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(bad ? `${bad} failed` : 'All good.'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
