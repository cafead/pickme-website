'use strict';
/*
 * The 3D cafe and garden (26 Dec 2026, owner: "make website only viewable with admin page. so it will be private"):
 * walk through the street, the cafe and the garden, and press things to try other looks. Owner logins only.
 *
 * - The scene is made elsewhere and arrives as one ZIP (index.html at the top, js, 3D models, pictures), put on the
 *   server at /admin/walk/upload. It lives in DATA_DIR/walk/site-<version>/, never in public/ and never in this public
 *   repository. The copy before the newest one is kept, so a page that is open when a new one arrives can go on.
 * - /admin/walk/ sends the owner to /admin/walk/<version>/. The version is in the address because Cloudflare tells
 *   browsers to keep .js files for 4 hours whatever we say: a new upload has new addresses, so it shows at once.
 *   Every file asks for the owner login; anyone else gets "Please log in.".
 * - One section for both (owner, 26 Dec 2026: "these 2 were planned to be same"): the dashboard has one tile, which opens
 *   /admin/walk/. Until the first ZIP is here that leads to the garden walkthrough (garden.js); after that a new build
 *   always takes the place of the one before, never a new tile. The garden page and its notes stay at /admin/garden/.
 * - The looks someone chooses stay in their own browser. Nothing is saved here. Calls between the owners: together.js.
 * - walk.json { current, previous, files, bytes, at }. Not in the website backups (the ZIP is the copy).
 */
const fs = require('fs');
const path = require('path');

const EXTRA = {
  wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json; charset=utf-8', bin: 'application/octet-stream',
  ktx2: 'image/ktx2', hdr: 'application/octet-stream', avif: 'image/avif', mp3: 'audio/mpeg',
};
// The scene may load only its own files; it may not talk to any other site.
const CSP = "default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const VERSION = /^[a-z0-9]{6,14}$/;

module.exports = function walk(x) {
  const { app, express, Store, str, bad, admin, audit, who, DATA_DIR } = x;
  const { safeParts, esc, plainPage, adminPage, zipData, planBundle } = require('./zip-site')({
    str, admin, what: '3D cafe', kinds: 'html, js, css, 3D models, fonts, sound and pictures', back: '3D cafe',
    locked: 'The 3D cafe is private.', types: EXTRA,
  });
  const DIR = path.join(DATA_DIR, 'walk');
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const store = new Store('walk.json', { current: '', previous: '' });
  const folder = (v) => path.join(DIR, `site-${v}`);
  const known = (v) => { const d = store.get(); return VERSION.test(v) && (v === d.current || v === d.previous); };
  // Folders nothing points to any more (an upload that stopped half way, copies older than the previous one).
  function tidy() {
    for (const f of fs.readdirSync(DIR)) if (/^site-/.test(f) && !known(f.slice(5))) fs.rmSync(path.join(DIR, f), { recursive: true, force: true });
  }
  tidy();

  const ready = () => { const v = store.get().current; return Boolean(v) && fs.existsSync(path.join(folder(v), 'index.html')); };
  const home = () => `/admin/walk/${store.get().current}/`;
  function pageHeaders(req, res, next) {
    res.set('Cache-Control', 'private, no-cache');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  }

  /* ---------- putting the ZIP on the server (owner) ---------- */
  const UPLOAD_JS = `
var f=document.getElementById('zip'),b=document.getElementById('go'),m=document.getElementById('msg');
b.addEventListener('click',function(){
  var file=f.files&&f.files[0];
  if(!file){m.textContent='Choose the ZIP file first.';return;}
  b.disabled=true;m.textContent='Uploading. Please keep this page open.';
  fetch('/api/admin/walk/bundle',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/zip'},body:file})
    .then(function(r){return r.json().catch(function(){return {};}).then(function(j){return {ok:r.ok,status:r.status,j:j};});})
    .then(function(o){
      b.disabled=false;
      if(o.ok){m.textContent='Done: '+o.j.files+' files are on the server. Opening the 3D cafe.';setTimeout(function(){location.href='/admin/walk/';},1200);}
      else m.textContent=o.status===401?'Please log in to the admin again, then come back.':(o.j&&o.j.error)||'The upload did not work. Please try again.';
    })
    .catch(function(){b.disabled=false;m.textContent='The upload did not get through. Check the internet and try again.';});
});`;
  function uploadPage(res) {
    const d = store.get();
    const on = ready();
    const when = on ? new Date(d.at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    plainPage(res, 200, '3D cafe', `<p><a href="/admin">Admin</a></p><h1>3D cafe</h1>
${on ? `<p>The 3D cafe is on the server: ${d.files} files, ${(d.bytes / 1048576).toFixed(1)} MB, put there ${esc(when)}. A new ZIP takes its place.</p>`
    : '<p><strong>The 3D cafe is not on the server yet.</strong> Choose the file walk-site.zip and press Upload. Only owner logins can open it.</p>'}
<input type="file" id="zip" accept=".zip,application/zip" aria-label="The ZIP file of the 3D cafe">
<button type="button" class="b" id="go">Upload</button>${on ? '<a class="b q" href="/admin/walk/">Open the 3D cafe</a>' : ''}
<p id="msg" role="status" aria-live="polite"></p><p><small>Only upload the ZIP made for this page: what is in it runs inside your owner login.</small></p><p><a href="/admin/garden/">The earlier garden walkthrough and its notes</a></p>`, UPLOAD_JS);
  }
  app.get('/admin/walk/upload', pageHeaders, adminPage, (req, res) => uploadPage(res));
  app.get(['/admin/walk', '/admin/walk/'], pageHeaders, adminPage, (req, res) => res.redirect(302, ready() ? home() : '/admin/garden/'));
  app.get('/admin/walk/:version/*', pageHeaders, (req, res, next) => (req.params[0] ? admin(req, res, next) : adminPage(req, res, next)), async (req, res) => {
    const none = () => res.status(404).type('txt').send('Not found.');
    if (!known(req.params.version)) return req.params[0] ? none() : res.redirect(302, '/admin/walk/'); // an old address: the newest one
    const f = safeParts(req.params[0] || 'index.html');
    if (!f) return none();
    // Also when a link inside the folder points out of it: the real place of the file must be inside the folder.
    let real = '', root = '';
    try { root = await fs.promises.realpath(folder(req.params.version)); real = await fs.promises.realpath(path.join(root, ...f.parts)); } catch { return none(); }
    if (!real.startsWith(root + path.sep)) return none();
    // The live line of together.js: older iPhones do not count wss: as 'self', so the address is written out.
    const host = String(req.headers.host || '');
    res.set('Content-Security-Policy', /^[a-z0-9.:-]+$/i.test(host) ? CSP.replace("connect-src 'self'", `connect-src 'self' wss://${host}`) : CSP);
    res.type(f.type).sendFile(path.relative(root, real), { root, dotfiles: 'deny', cacheControl: false }, (e) => { if (e && !res.headersSent) none(); });
  });

  let busy = false;
  const rawZip = express.raw({ type: () => true, limit: '60mb' });
  const zipError = (err, req, res, next) => { // eslint-disable-line no-unused-vars
    const big = err && err.type === 'entity.too.large';
    res.status(big ? 413 : 400).json({ error: big ? 'That ZIP is too large (60 MB at most).' : 'The upload could not be read.' });
  };
  app.post('/api/admin/walk/bundle', admin, rawZip, async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, 'Choose the ZIP file of the 3D cafe.');
    if (busy) return res.status(409).json({ error: 'Another upload is going on. Please wait a moment.' });
    busy = true;
    const version = Date.now().toString(36);
    const to = folder(version);
    try {
      const { plan, total } = planBundle(req.body);
      for (const q of plan) {
        const file = path.join(to, ...q.parts);
        await fs.promises.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
        await fs.promises.writeFile(file, zipData(req.body, q.e), { mode: 0o600, flag: 'wx' });
      }
      const old = store.get();
      await store.set({ current: version, previous: old.current || '', files: plan.length, bytes: total, at: new Date().toISOString() });
      try { tidy(); } catch (e) { console.error('3D cafe: old copy not removed:', e.message); }
      audit(who(req), 'walk-uploaded', `${plan.length} files`);
      res.json({ ok: true, files: plan.length, bytes: total });
    } catch (e) {
      await fs.promises.rm(to, { recursive: true, force: true }).catch(() => {});
      const plain = e && /ZIP|part of the page|could not be read|too large|twice|packed/.test(e.message);
      if (!plain) console.error('3D cafe upload failed:', e && e.message);
      bad(res, plain ? e.message : 'That ZIP could not be put on the server. Please try again.');
    } finally { busy = false; }
  }, zipError);
};
