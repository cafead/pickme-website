// Runs on the Mac beside the iPad simulator. Maestro can tap, but it cannot put a finger on Touch ID or change light and
// dark; its flows ask this helper, which does it with Apple's own simctl.
//   node tests/ipad/sim-helper.js serve <simulator id> [port, 3112]      answers http://localhost:3112/<what>
//   node tests/ipad/sim-helper.js faults <test cafe> <password>          prints the faults the app itself reported
// what: enrol | unenrol | match (a right finger, again and again for 12 seconds) | nomatch (one wrong finger) | stop | dark | light
'use strict';
const { execFile } = require('child_process');
const http = require('http');
const [mode, a, b] = process.argv.slice(2);

async function faults() {
  const post = await fetch(`${a}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: b }) });
  const cookie = (post.headers.get('set-cookie') || '').split(';')[0];
  const rows = ((await (await fetch(`${a}/api/admin/ipad/reports`, { headers: { cookie } })).json()).rows || []).filter((r) => r.kind === 'crash');
  for (const r of rows) console.log(`${r.count || 1} x ${r.text}\n   in ${r.where || '?'}, version ${r.version || '?'}\n${String(r.stack || '').split('\n').slice(0, 6).map((l) => `   ${l}`).join('\n')}`);
}

function serve() {
  const sim = (...args) => new Promise((done) => execFile('xcrun', ['simctl', ...args], (e, out, err) => done(e ? `failed: ${String(err || e.message).trim().slice(0, 200)}` : 'ok')));
  const note = (name) => sim('spawn', a, 'notifyutil', '-p', name);
  const enrol = async (on) => { const r = await sim('spawn', a, 'notifyutil', '-s', 'com.apple.BiometricKit.enrollmentChanged', on ? '1' : '0'); await note('com.apple.BiometricKit.enrollmentChanged'); return r; };
  // iPad Air has Touch ID and iPad Pro has Face ID; the one that is not there ignores its message
  const touch = async (word) => { const r = await note(`com.apple.BiometricKit_Sim.fingerTouch.${word}`); await note(`com.apple.BiometricKit_Sim.pearl.${word}`); return r; };
  let round = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const does = {
    enrol: () => enrol(true), unenrol: () => enrol(false),
    // The question comes up a moment after the app does and nobody knows when, so the finger is offered more than once.
    match: async () => { const mine = ++round; const until = Date.now() + 12000; const first = await touch('match'); (async () => { while (mine === round && Date.now() < until) { await wait(800); if (mine === round) await touch('match'); } })(); return first; },
    nomatch: () => { round += 1; return touch('nomatch'); },
    stop: async () => { round += 1; return 'ok'; },
    dark: () => sim('ui', a, 'appearance', 'dark'), light: () => sim('ui', a, 'appearance', 'light'),
  };
  http.createServer(async (req, res) => {
    const what = req.url.replace(/[^a-z]/g, '');
    if (!Object.prototype.hasOwnProperty.call(does, what)) { res.writeHead(404); res.end('unknown'); return; }
    const said = await does[what]();
    console.log(new Date().toISOString().slice(11, 19), what, said);
    res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end(said);
  }).listen(Number(b) || 3112, '127.0.0.1', () => console.log('helper ready for', a));
}
if (mode === 'faults') faults().catch((e) => { console.error(e.message); process.exit(1); });
else if (mode === 'serve' && a) serve();
else { console.error('serve <simulator id> [port] | faults <test cafe> <password>'); process.exit(1); }
