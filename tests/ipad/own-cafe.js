// For tests that need a cafe of their own: starts server.js with an empty data folder in /tmp and stand-ins for outside services.
//   const cafe = await start({ port, env });   cafe.call(method, path, body, headers) gives { s, d };   cafe.stop()
//   const url = await fake((req, body) => ({ status, json }))   a local stand-in service; it never goes to the internet
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const servers = [];
exports.fake = (answer) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', async () => {
      const a = await answer(req, Buffer.concat(parts));
      res.writeHead(a.status || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(a.json));
    });
  });
  s.listen(0, '127.0.0.1', () => { servers.push(s); ok(`http://127.0.0.1:${s.address().port}`); });
});
exports.start = async ({ port, env = {}, dir = fs.mkdtempSync('/tmp/pm-own-') }) => {
  const child = spawn('node', ['server/server.js'], { cwd: path.join(__dirname, '../..'), env: { PATH: process.env.PATH, HOME: process.env.HOME, DATA_DIR: dir, ADMIN_PASSWORD: 'test-pass-123', PORT: String(port), LAUNCH_AT: '2020-01-01T00:00:00Z', ROUTES: 'off', ...env }, stdio: ['ignore', fs.openSync(path.join(dir, 'log.txt'), 'a'), fs.openSync(path.join(dir, 'log.txt'), 'a')] });
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 60; i += 1) { try { await fetch(`${base}/api/content`); break; } catch (e) { await new Promise((r) => { setTimeout(r, 200); }); } }
  const call = async (m, p, body, more = {}) => {
    const raw = Buffer.isBuffer(body);
    const r = await fetch(base + p, { method: m, headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(call.token ? { 'X-PM-Auth': call.token } : {}), ...more }, ...(body ? { body: raw ? body : JSON.stringify(body) } : {}) });
    const type = r.headers.get('content-type') || '';
    return { s: r.status, type, d: /json/.test(type) ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  call.token = (await call('POST', '/api/ipad/login', { password: 'test-pass-123', device: 'Test' })).d.token;
  return { base, dir, call, stop: () => new Promise((ok) => { child.once('exit', ok); child.kill(); }), end: () => { servers.forEach((s) => s.close()); fs.rmSync(dir, { recursive: true, force: true }); } };
};
exports.until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await new Promise((r) => { setTimeout(r, 120); }); } return null; };
let bad = 0;
exports.ok = (name, v) => { if (!v) bad += 1; console.log(v ? 'ok  ' : 'FAIL', name); };
exports.done = () => { console.log(bad ? `${bad} FAILED` : 'All passed'); process.exit(bad ? 1 : 0); };
