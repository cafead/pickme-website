'use strict';
// Two owners in the 3D cafe: node tests/together/two-owners.js
// Starts the server on a throw-away data folder with stand-ins for Google and Claude, and calls from one login to the other.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const WebSocket = require('ws');
const PORT = 3187, URL_ = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-together-'));
let bad = 0;
const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : more); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await wait(60); } return null; };
const byteOf = (x) => { let v = Math.max(-32635, Math.min(32635, Math.round(x * 32767))); const s = v < 0 ? 128 : 0; if (s) v = -v; v += 132; let e = 7; for (let m = 0x4000; e > 0 && !(v & m); m >>= 1) e--; return ~(s | (e << 4) | ((v >> (e + 3)) & 15)) & 255; };

const asked = { google: [], claude: [] };
const stand = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
    const j = JSON.parse(b || '{}'); r.setHeader('content-type', 'application/json');
    if (/generateContent/.test(q.url)) {
      asked.google.push(j); const n = j.contents[0].parts.filter((p) => p.inline_data).length;
      return r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(Array.from({ length: n }, (_, i) => ({ n: i + 1, text: `piece ${i + 1}`, en: '' }))) }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } }));
    }
    asked.claude.push(j);
    r.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: j.model, stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 500, output_tokens: 200 }, content: [{ type: 'text', text: JSON.stringify({ summary: 'They talked about the gate.', items: [{ text: 'Two plants beside the gate', where: 'gate', at: 1, decided: true, question: '' }] }) }] }));
  });
});

(async () => {
  await new Promise((r) => stand.listen(0, r)); const S = `http://127.0.0.1:${stand.address().port}`;
  const start = async () => {
    const p = spawn('node', ['server/server.js'], { cwd: path.join(__dirname, '../..'), env: { ...process.env, DATA_DIR: dir, ADMIN_PASSWORD: 'test-pass-123', PORT: String(PORT), ROUTES: 'off', TALKS_GEMINI_KEY: 'test', GEMINI_URL: S, ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: S, NO_PROXY: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'inherit'] });
    await until(() => fetch(URL_ + '/privacy').then((r) => r.ok, () => false), 20000); return p;
  };
  let srv = await start();
  const login = async (b) => { const r = await fetch(URL_ + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return (r.headers.get('set-cookie') || '').split(';')[0]; };
  const A = await login({ password: 'test-pass-123' });
  const api = async (c, p, method = 'GET', body) => { const r = await fetch(URL_ + p, { method, headers: { cookie: c, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
  await api(A, '/api/admin/owners', 'POST', { username: 'dipendra', name: 'Dipendra Test', password: 'second-pass-1' });
  await api(A, '/api/admin/staff', 'POST', { username: 'counter', name: 'Counter', password: 'staff-pass-1' });
  const B = await login({ username: 'dipendra', password: 'second-pass-1' }), C = await login({ username: 'counter', password: 'staff-pass-1' });
  ok('three logins', A && B && C);

  const line = (cookie, origin = URL_, place = 'walk') => new Promise((r) => {
    const w = new WebSocket(`ws://127.0.0.1:${PORT}/api/admin/${place}/live`, { headers: { cookie, origin } }), o = { w, m: [], bin: [], send: (m) => w.send(JSON.stringify(m)), last: (t) => o.m.filter((q) => q.t === t).pop() };
    w.on('message', (d, b) => (b ? o.bin.push(d) : o.m.push(JSON.parse(d)))); w.on('open', () => { o.up = true; r(o); }); w.on('close', (c) => { o.closed = c; }); w.on('error', (e) => { o.err = e.message; r(o); });
  });
  ok('nobody without a login', /401/.test((await line('')).err)); ok('not a staff login', /401/.test((await line(C)).err)); ok('not from another website', /403/.test((await line(A, 'https://evil.example')).err));
  ok('talks closed to staff', (await api(C, '/api/admin/walk/talks')).s === 401);

  let a = await line(A), b = await line(B);
  await until(() => a.last('state')?.here.length === 2); ok('each is known by the login', a.last('you').id === 'arpana' && b.last('you').id === 'dipendra' && a.last('state').here.length === 2);
  a.send({ t: 'p', x: 1 }); a.send({ t: 'call' }); ok('it rings', await until(() => b.last('state')?.call?.state === 'ring')); ok('nothing passes before the answer', !b.last('p'));
  a.send({ t: 'answer' }); await wait(100); ok('the caller cannot answer for the other', b.last('state').call.state === 'ring');
  b.send({ t: 'answer' }); ok('the call is on', await until(() => a.last('state')?.call?.state === 'on' && a.last('ice') && b.last('ice')));
  a.send({ t: 'p', x: 2, y: 0, z: 3, yaw: 1, pitch: 0, sit: 4, v: 1 }); ok('place and seat arrive', (await until(() => b.last('p')))?.sit === 4);
  a.send({ t: 'rtc', d: { desc: 'x' } }); a.send({ t: 'look', code: 'PM1-abc', first: true }); ok('line set-up and looks arrive', await until(() => b.last('rtc') && b.last('look')?.code === 'PM1-abc'));

  const talk = (who, f, secs, flags, from = 0) => { const n = Math.round(secs * 25); return (async () => { const t0 = Date.now(); for (let i = 0; i < n; i++) { const q = Buffer.alloc(645); q[0] = flags; q.writeUInt32LE(from + i * 640, 1); for (let k = 0; k < 640; k++) q[5 + k] = byteOf(0.4 * Math.sin(2 * Math.PI * f * (from + i * 640 + k) / 16000)); who.w.send(q); await wait(Math.max(0, t0 + (i + 1) * 40 - Date.now())); } })(); };
  await talk(a, 300, 0.4, 1); ok('voice reaches the other one', b.bin.length === 10 && a.bin.length === 0, `${b.bin.length}`);
  ok('nothing is kept without a yes', !fs.readdirSync(path.join(dir, 'walk-talks')).length);
  a.send({ t: 'rec', ask: true }); await until(() => b.last('state').call.rec?.state === 'asked'); a.send({ t: 'rec', yes: true }); await wait(100); ok('one cannot say yes to the own question', a.last('state').call.rec.state === 'asked');
  b.send({ t: 'rec', yes: false }); ok('no means no', await until(() => a.last('state').call.rec === null)); a.send({ t: 'rec', ask: true }); await until(() => b.last('state').call.rec); b.send({ t: 'rec', yes: true });
  ok('both see the recording', await until(() => a.last('state').call.rec?.state === 'on' && b.last('state').call.rec?.state === 'on'));
  await talk(a, 300, 1.2, 2, 99840); await wait(1500); await talk(b, 700, 1.2, 2, 640); a.send({ t: 'note', text: 'Paint the gate <b>green</b>', where: 'gate' }); a.send({ t: 'tried', text: 'Sofa: Sage', where: 'lounge' });
  ok('the note is told to both', await until(() => b.last('noted')?.text.includes('gate'))); b.send({ t: 'rec', stop: true }); ok('either one can stop it', await until(() => a.last('state').call.rec === null));
  const T = (await api(A, '/api/admin/walk/talks')).j; ok('one talk is kept', T.talks.length === 1 && T.talks[0].voice && T.talks[0].sec >= 3, JSON.stringify(T)); const id = T.talks[0].id;
  ok('files only for the server', (fs.statSync(path.join(dir, 'walk-talks', `${id}.arpana`)).mode & 0o77) === 0);

  const wavOf = async (h) => { const r = await fetch(`${URL_}/api/admin/walk/talks/${id}/voice.wav`, { headers: { cookie: B, ...h } }); return { r, b: Buffer.from(await r.arrayBuffer()) }; }, W = await wavOf({}), full = W.b;
  const power = (f, s, e) => { let x = 0, y = 0; for (let i = Math.round(s * 16000); i < e * 16000; i++) { const v = full.readInt16LE(44 + i * 2) / 32768; x += v * Math.cos(2 * Math.PI * f * i / 16000); y += v * Math.sin(2 * Math.PI * f * i / 16000); } return Math.hypot(x, y) / ((e - s) * 8000); };
  ok('the sound file is whole', full.toString('latin1', 0, 4) === 'RIFF' && full.readUInt32LE(40) === full.length - 44); ok('both voices, one after the other', power(300, 0.3, 0.9) > 0.3 && power(700, 0.3, 0.9) < 0.02 && power(700, 3.1, 3.6) > 0.3 && power(300, 3.1, 3.6) < 0.02, [power(300, .3, .9), power(700, 3.1, 3.6), power(300, 3.1, 3.6)].join());
  const R = await wavOf({ Range: 'bytes=101-5000' }); ok('a part of it (iPhone asks this way)', R.r.status === 206 && R.b.equals(full.subarray(101, 5001))); const R2 = await wavOf({ Range: 'bytes=0-1' }); ok('the first two bytes', R2.r.status === 206 && R2.b.toString() === 'RI');
  ok('not for staff', (await fetch(`${URL_}/api/admin/walk/talks/${id}/voice.wav`, { headers: { cookie: C } })).status === 401);

  ok('writing down starts', (await api(B, `/api/admin/walk/talks/${id}/write`, 'POST', {})).s === 200); const one = await until(async () => { const j = (await api(A, `/api/admin/walk/talks/${id}`)).j; return !j.job || j.job.state === 'failed' ? j : null; }, 15000);
  ok('who said what, in order', one.turns.length === 2 && one.turns[0].who === 'arpana' && one.turns[1].who === 'dipendra', JSON.stringify(one)); ok('the list is a suggestion', one.summary && one.list.some((i) => i.from === 'talk' && i.state === 'open') && one.list.some((i) => i.from === 'note'));
  ok('Claude gets the talk, the note and the tried look', /piece 1/.test(JSON.stringify(asked.claude[0].messages)) && /Paint the gate/.test(JSON.stringify(asked.claude[0].messages)) && /Sofa: Sage/.test(JSON.stringify(asked.claude[0].messages))); ok('the cost is counted', (await api(A, '/api/admin/walk/talks')).j.text.usd >= 0.01);
  const it = one.list.find((i) => i.from === 'talk'), pt = await api(B, `/api/admin/walk/talks/${id}/list/${it.id}`, 'PATCH', { state: 'approved', text: 'Three plants beside the gate' }); ok('a change can be edited and approved', pt.s === 200 && pt.j.list.some((i) => i.state === 'approved'), JSON.stringify(pt)); await api(B, `/api/admin/walk/talks/${id}/write`, 'POST', {});
  const two = await until(async () => { const j = (await api(A, `/api/admin/walk/talks/${id}`)).j; return j.job ? null : j; }); ok('what was approved stays when the list is made again', two.list.some((i) => i.state === 'approved' && /^Three/.test(i.text)) && asked.google.length === 1, JSON.stringify(two.list));

  const a2 = await line(A); ok('the same login on a second screen takes over', (await until(() => a.closed)) === 4001 && a2.last); await until(() => a2.last('state')); ok('and is still in the call', a2.last('state').call?.state === 'on');
  b.w.terminate(); await until(() => a2.last('state').call?.away.includes('dipendra')); b = await line(B); ok('a lost phone comes back into the call', await until(() => b.last('state')?.call?.state === 'on' && !b.last('state').call.away.length));
  a2.send({ t: 'rec', ask: true }); await until(() => b.last('state').call.rec); b.send({ t: 'rec', yes: true }); await until(() => a2.last('state').call.rec?.state === 'on'); await talk(a2, 300, 0.4, 2); a2.send({ t: 'end' }); ok('ending the call ends the recording', await until(async () => { const l = (await api(A, '/api/admin/walk/talks')).j.talks; return l.length === 2 && !l[0].recording; }));
  await api(B, `/api/admin/walk/talks/${id}?only=voice`, 'DELETE'); ok('the sound alone can go', !fs.existsSync(path.join(dir, 'walk-talks', `${id}.arpana`)) && (await api(A, `/api/admin/walk/talks/${id}`)).j.turns.length === 2); await api(B, `/api/admin/walk/talks/${id}`, 'DELETE'); ok('all of it can go', (await api(A, '/api/admin/walk/talks')).j.talks.length === 1);
  ok('no deleted words stay in the data folder', !fs.readdirSync(dir).filter((f) => /^walk-talks\.json/.test(f)).some((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('Three plants')));
  b.send({ t: 'call' }); await until(() => a2.last('state').call?.state === 'ring'); a2.send({ t: 'end' }); ok('a call can be declined', await until(() => b.last('state').why === 'declined'));
  // The new cafe (27 Dec 2026): the same line, but its own visits, calls and talks; the money is one for both.
  const N = '/api/admin/new-cafe/talks';
  ok('new cafe: not without a login, not for staff', /401/.test((await line('', URL_, 'new-cafe')).err) && /401/.test((await line(C, URL_, 'new-cafe')).err) && (await api(C, N)).s === 401);
  ok('no line for a place that is not there', /404/.test((await line(A, URL_, 'other')).err));
  const w1 = await line(A), w2 = await line(B), n1 = await line(A, URL_, 'new-cafe'); await until(() => n1.last('state'));
  ok('one in each cafe do not see each other', n1.last('state').here.length === 1 && !w1.closed);
  const n2 = await line(B, URL_, 'new-cafe'); ok('both in the new cafe do', await until(() => n1.last('state')?.here.length === 2));
  n1.send({ t: 'call' }); await until(() => n2.last('state')?.call?.state === 'ring'); n2.send({ t: 'answer' });
  ok('a call in the new cafe, and none in the first', (await until(() => n1.last('state')?.call?.state === 'on')) && !w1.last('state').call && !w2.last('state').call);
  w1.m.length = 0; w2.m.length = 0; w2.bin.length = 0; n1.send({ t: 'p', x: 7, y: 0, z: 8, yaw: 1, pitch: 0, v: 1 }); await until(() => n2.last('p')); await talk(n1, 300, 0.4, 1);
  ok('place and voice stay in that cafe', n2.last('p').x === 7 && n2.bin.length > 0 && !w2.last('p') && !w2.bin.length);
  const before = (await api(A, '/api/admin/walk/talks')).j.talks.length;
  n1.send({ t: 'rec', ask: true }); await until(() => n2.last('state').call.rec); n2.send({ t: 'rec', yes: true }); await until(() => n1.last('state').call.rec?.state === 'on'); await talk(n1, 300, 2, 1); n1.send({ t: 'end' });
  ok('a talk of the new cafe is only in its own list', (await until(async () => (await api(A, N)).j.talks.length === 1)) && (await api(A, '/api/admin/walk/talks')).j.talks.length === before && fs.readdirSync(path.join(dir, 'walk-new-cafe-talks')).length > 0);
  const nid = (await api(A, N)).j.talks[0].id; ok('and cannot be opened from the first', (await api(A, `/api/admin/walk/talks/${nid}`)).s === 404);
  await api(A, `${N}/free`, 'POST', { on: true }); ok('the free switch is one for both', (await api(A, '/api/admin/walk/talks')).j.text.free === true); await api(A, '/api/admin/walk/talks/free', 'POST', { on: false }); ok('from either side', (await api(A, N)).j.text.free === false);
  for (const o of [w1, w2, n1, n2]) o.w.close();

  srv.kill(); await wait(400); srv = await start(); ok('talks are there after a restart', (await api(A, '/api/admin/walk/talks')).j.talks.length === 1);
  srv.kill(); stand.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
