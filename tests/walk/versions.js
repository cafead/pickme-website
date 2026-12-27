'use strict';
// New 3D versions from the cloud, in both places: node tests/walk/versions.js
// Starts the server on a throw-away data folder. With SHOTS=<folder> (and playwright) it also presses the buttons in a browser.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const PORT = 3188, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-walk-'));
let bad = 0;
const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more); };
const zlib = require('zlib');
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
function zip(files) { // a small ZIP written by hand, packed
  const a = [], z = []; let at = 0;
  for (const [n, t] of Object.entries(files)) {
    const name = Buffer.from(n), raw = Buffer.from(t), d = zlib.deflateRawSync(raw), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt32LE(crc(raw), 10); h.writeUInt32LE(d.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(name.length, 22);
    const off = Buffer.alloc(14); off.writeUInt32LE(at, 10);
    a.push(Buffer.from('PK\x03\x04'), h, name, d); z.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), h, off, name);
    at += 30 + name.length + d.length;
  }
  const c = Buffer.concat(z), e = Buffer.alloc(18), n = Object.keys(files).length;
  e.writeUInt16LE(n, 4); e.writeUInt16LE(n, 6); e.writeUInt32LE(c.length, 8); e.writeUInt32LE(at, 12);
  return Buffer.concat([...a, c, Buffer.from('PK\x05\x06'), e]);
}
const site = (t) => zip({ 'index.html': `<!doctype html><title>${t}</title><h1>${t}</h1>`, 'js/main.js': `// ${t}` });

(async () => {
  const start = async () => {
    const p = spawn('node', ['server/server.js'], { cwd: path.join(__dirname, '../..'), env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: 'test-pass-123', PORT: String(PORT), ROUTES: 'off' }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 200; i++) { if (await fetch(B + '/privacy').then((r) => r.ok, () => false)) return p; await new Promise((r) => setTimeout(r, 100)); }
    throw new Error('The test server did not start.');
  };
  let srv = await start();
  const login = async (b) => { const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return (r.headers.get('set-cookie') || '').split(';')[0]; };
  const A = await login({ password: 'test-pass-123' });
  const api = async (c, p, body) => { const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { cookie: c, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
  await api(A, '/api/admin/staff', { username: 'counter', name: 'Counter', password: 'staff-pass-1' });
  const C = await login({ username: 'counter', password: 'staff-pass-1' });
  const page = async (p, c = A) => { const r = await fetch(B + p, { headers: { cookie: c } }); return { s: r.status, t: await r.text(), u: r.url.replace(B, '') }; };
  const send = async (place, key, z, q = '') => { const r = await fetch(`${B}/api/3d-inbox/${place}${q}`, { method: 'POST', headers: { 'content-type': 'application/zip', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: z }); return { s: r.status, j: await r.json().catch(() => null) }; };
  const state = async (id = 'walk') => (await api(A, '/api/admin/walk/state')).j.places.find((p) => p.id === id);
  const upload = (place, z, c = A) => fetch(`${B}/api/admin/${place}/bundle`, { method: 'POST', headers: { cookie: c, 'content-type': 'application/zip' }, body: z });

  ok('the new cafe says it is being made', /is being made/.test((await page('/admin/new-cafe/')).t));
  for (const p of ['/admin/new-cafe/', '/admin/new-cafe/upload', '/admin/walk/upload']) ok(`${p} is closed to staff and visitors`, (await page(p, C)).s === 401 && (await page(p, '')).s === 401);
  ok('state and key are closed to staff', (await api(C, '/api/admin/walk/state')).s === 401 && (await api(C, '/api/admin/walk/key', { on: true })).s === 401);
  ok('nothing can be sent while there is no key', (await send('walk', 'x'.repeat(48), site('no'))).s === 401 && (await send('walk', '', site('no'))).s === 401);
  ok('an upload by hand is shown at once', (await upload('walk', site('One'))).ok && /One/.test((await page('/admin/walk/')).t));

  let key = (await api(A, '/api/admin/walk/key', { on: true })).j.key;
  ok('the key is not kept in plain words', key.length > 40 && !fs.readFileSync(path.join(dir, 'walk-key.json'), 'utf8').includes(key));
  ok('a wrong key is refused', (await send('walk', key.slice(0, -1) + (key.endsWith('A') ? 'B' : 'A'), site('no'))).s === 401);
  const two = await send('walk', key, site('Two'), `?note=${encodeURIComponent('Joystick <b>for</b> phones')}`);
  ok('the key sends a version', two.s === 200 && two.j.waiting, JSON.stringify(two));
  ok('it waits and nothing changes', /One/.test((await page('/admin/walk/')).t) && (await state()).waiting.note.startsWith('Joystick'));
  ok('the owner can look first', /Two/.test((await page(`/admin/walk/${two.j.waiting}/`)).t) && (await page(`/admin/walk/${two.j.waiting}/js/main.js`, C)).s === 401);
  ok('the note cannot carry code', !(await page('/admin/walk/upload')).t.includes('<b>for</b>'));
  ok('the key cannot show it, and opens nothing else', (await fetch(`${B}/api/admin/walk/show`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ version: two.j.waiting }) })).status === 401 && (await fetch(`${B}/api/admin/walk/state`, { headers: { authorization: `Bearer ${key}` } })).status === 401);
  const three = await send('walk', key, site('Three'));
  ok('a press meant for the older one shows nothing', (await api(A, '/api/admin/walk/show', { version: two.j.waiting })).s === 409 && /One/.test((await page('/admin/walk/')).t));
  ok('staff cannot show it', (await api(C, '/api/admin/walk/show', { version: three.j.waiting })).s === 401);
  srv.kill(); await new Promise((r) => srv.on('exit', r)); srv = await start();
  ok('it still waits after a restart', (await state()).waiting?.version === three.j.waiting && /Three/.test((await page(`/admin/walk/${three.j.waiting}/`)).t));
  ok('Show it', (await api(A, '/api/admin/walk/show', { version: three.j.waiting })).s === 200 && /Three/.test((await page('/admin/walk/')).t) && !(await state()).waiting);
  ok('Go back', (await api(A, '/api/admin/walk/back', { version: (await state()).before.version })).s === 200 && /One/.test((await page('/admin/walk/')).t));
  ok('and forward again', (await api(A, '/api/admin/walk/back', { version: three.j.waiting })).s === 200 && /Three/.test((await page('/admin/walk/')).t));
  ok('a file that is no ZIP changes nothing', (await send('walk', key, Buffer.from('hello'))).s === 400 && !(await state()).waiting);
  ok('code files of a server are refused', (await send('walk', key, zip({ 'index.html': 'x', '../up.js': 'x' }))).s === 400);

  const cave = await send('new-cafe', key, site('Cave'), '?note=First%20look');
  ok('the new cafe takes its own versions', cave.s === 200 && (await state('new-cafe')).waiting && !(await state()).waiting);
  ok('its first one waits on its page', /New version ready/.test((await page('/admin/new-cafe/')).t));
  ok('versions of one cafe do not open in the other', (await page(`/admin/walk/${cave.j.waiting}/js/main.js`)).s === 404);

  if (process.env.SHOTS) {
    const { chromium } = require('playwright');
    const br = await chromium.launch(), out = process.env.SHOTS;
    for (const w of [360, 1280]) {
      const ctx = await br.newContext({ viewport: { width: w, height: 800 } }), pg = await ctx.newPage(), errs = [];
      const [name, value] = A.split(/=(.*)/s);
      await ctx.addCookies([{ name, value, url: B }]);
      pg.on('pageerror', (e) => { if (!/ViewTransition/.test(e.message)) errs.push(e.message); } /* the site's page fade is left out when a page is changed quickly */);
      await send('new-cafe', key, site('Cave'), '?note=First%20look');
      await pg.goto(`${B}/admin`); await pg.waitForSelector('.pk-new3d'); ok(`${w}: both tiles are there`, await pg.locator('a[href="/admin/walk/"]').count() === 1 && await pg.locator('a[href="/admin/new-cafe/"]').count() === 1);
      await pg.screenshot({ path: `${out}/dash-${w}.png`, fullPage: true });
      const wide = () => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(`${w}: the dashboard fits`, (await wide()) <= 0);
      await pg.goto(`${B}/admin/walk/upload`);
      await pg.locator('summary', { hasText: 'Sending' }).click();
      await pg.screenshot({ path: `${out}/manage-${w}.png`, fullPage: true });
      ok(`${w}: the versions page fits`, (await wide()) <= 0);
      await pg.goto(`${B}/admin/new-cafe/upload`);
      await pg.screenshot({ path: `${out}/new-${w}.png`, fullPage: true });
      await pg.goto(`${B}/admin`); await pg.click('.pk-new3d button');
      await pg.click('.pk-new3d a:has-text("Open it")'); await pg.waitForSelector('h1:has-text("Cave")');
      ok(`${w}: Show it on the dashboard opens the new version`, /\/admin\/new-cafe\/[a-z0-9]+\/$/.test(pg.url()), pg.url());
      if (w === 360) {
        await pg.goto(`${B}/admin/walk/upload`); await pg.locator('summary', { hasText: 'Sending' }).click();
        await pg.click('[data-key=on]'); await pg.click('[data-key=on]'); await pg.waitForSelector('.key');
        const fresh = await pg.inputValue('.key');
        await pg.screenshot({ path: `${out}/key-${w}.png`, fullPage: true });
        ok('a new key stops the old one', (await send('walk', key, site('no'))).s === 401 && (await send('walk', fresh, site('Four'))).s === 200);
        key = fresh;
        await pg.goto(`${B}/admin/walk/upload`); await pg.click('[data-do=drop]'); await pg.waitForFunction(() => !document.querySelector('.box'));
        ok('Remove it', !(await state()).waiting);
      }
      ok(`${w}: no script errors`, !errs.length, errs.join());
      await ctx.close();
    }
    await br.close();
  }
  await api(A, '/api/admin/walk/key', { on: false });
  ok('a stopped key sends nothing', (await send('walk', key, site('no'))).s === 401);
  srv.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `${bad} FAILED` : 'All good.');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
