// Puts a small made-up 3D page into a TEST cafe, in both 3D places, through the site's own upload route. The real 3D cafes
// are private and never in this repository; this one only proves that the iPad app opens such a page: signed in, full
// screen, touch, the microphone question, and leaving again.
//   node tests/ipad/fake-3d.js http://localhost:3111 test-pass-123
'use strict';
const zlib = require('zlib');
const [base = 'http://localhost:3111', password = 'test-pass-123'] = process.argv.slice(2);
if (!/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\/?$/.test(base)) { console.error('Only for a test cafe on this machine, never the live website.'); process.exit(1); }

const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
function zip(files) { // written by hand, as in tests/walk/versions.js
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

const page = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#1b1612;color:#fff;font:600 20px -apple-system,Helvetica,Arial,sans-serif}
canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none}
#say{position:fixed;left:24px;bottom:24px;padding:16px 20px;border-radius:16px;background:rgba(0,0,0,.6);line-height:1.5;pointer-events:none}
button{position:fixed;right:24px;bottom:24px;min-height:56px;padding:0 24px;border:0;border-radius:16px;background:#D0A24A;color:#1b1612;font:inherit}</style></head>
<body><canvas id="c"></canvas><div id="say"><div>${title}</div><div id="gl">Drawing: no</div><div id="who">Signed in: asking</div><div id="size"></div><div id="touch">Dragged: 0</div><div id="fps"></div><div id="mic">Microphone: not asked</div></div>
<button id="ask" type="button">Ask for the microphone</button><script src="js/main.js"></script></body></html>`;
// The page may not run code written inside the HTML (the server's own rule), so it is a file of its own.
const main = `'use strict';
const $ = (id) => document.getElementById(id), say = (id, t) => { $(id).textContent = t; };
const c = $('c'), gl = c.getContext('webgl2');
let turn = 0.6, tilt = 0.5, drags = 0, last = null;
const size = () => { const r = Math.min(devicePixelRatio || 1, 2); c.width = innerWidth * r; c.height = innerHeight * r; say('size', 'Screen: ' + innerWidth + ' x ' + innerHeight); };
addEventListener('resize', size); size();
c.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; });
c.addEventListener('pointermove', (e) => { if (!last) return; turn += (e.clientX - last[0]) / 150; tilt += (e.clientY - last[1]) / 150; last = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => { if (last) { drags += 1; say('touch', 'Dragged: ' + drags); } last = null; });
addEventListener('pointercancel', () => { if (last) say('touch', 'Drag taken away by the app'); last = null; });
fetch('/api/auth/me').then((r) => r.json()).then((d) => say('who', d.role === 'admin' ? 'Signed in: yes' : 'Signed in: no')).catch(() => say('who', 'Signed in: no'));
$('ask').addEventListener('click', () => {
  if (!navigator.mediaDevices) { say('mic', 'Microphone: not offered here'); return; }
  say('mic', 'Microphone: asking');
  navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); say('mic', 'Microphone: yes'); }, (e) => say('mic', 'Microphone: ' + e.name));
});
if (gl) {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\\nuniform float a,b,w; out vec3 k; void main(){ int i=gl_VertexID%6, f=gl_VertexID/6; vec2 q=vec2(i==1||i==2||i==4,i==2||i==4||i==5)*2.-1.; vec3 v=vec3(q,1.); if(f%2==1) v.z=-1.; if(f/2==1) v=v.zxy; if(f/2==2) v=v.yzx; k=vec3(.82,.64,.29)*(.45+.18*float(f/2))+.05*float(f%2); v.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.xz; v.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*v.yz; v.z+=5.; gl_Position=vec4(v.x*1.8/w,v.y*1.8,v.z-1.,v.z); }'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\\nprecision mediump float; in vec3 k; out vec4 o; void main(){ o=vec4(k,1.); }'));
  gl.linkProgram(p); gl.useProgram(p); gl.enable(gl.DEPTH_TEST);
  const u = (n) => gl.getUniformLocation(p, n), ua = u('a'), ub = u('b'), uw = u('w');
  let n = 0, t0 = performance.now();
  const draw = (t) => {
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0.1, 0.09, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    turn += 0.004; gl.uniform1f(ua, turn); gl.uniform1f(ub, tilt); gl.uniform1f(uw, c.width / c.height); gl.drawArrays(gl.TRIANGLES, 0, 36);
    n += 1; if (t - t0 > 1000) { say('fps', 'Frames a second: ' + Math.round(n * 1000 / (t - t0))); n = 0; t0 = t; }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  say('gl', gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.getError() ? 'Drawing: WebGL2' : 'Drawing: failed ' + gl.getProgramInfoLog(p));
}
`;

(async () => {
  const url = base.replace(/\/$/, '');
  const r = await fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  if (!r.ok || !cookie) throw new Error(`Could not sign in to the test cafe (${r.status}).`);
  for (const [place, title] of [['walk', 'Test 3D cafe'], ['new-cafe', 'Test new cafe']]) {
    const up = await fetch(`${url}/api/admin/${place}/bundle`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/zip' }, body: zip({ 'index.html': page(title), 'js/main.js': main }) });
    if (!up.ok) throw new Error(`${place}: ${up.status} ${await up.text()}`);
    const see = await fetch(`${url}/admin/${place}/`, { headers: { cookie } });
    if (!(await see.text()).includes(title)) throw new Error(`${place}: uploaded, but the page does not show it.`);
    console.log(`${title}: ready at ${see.url}`);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
