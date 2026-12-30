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
 * - The looks someone chooses save by themselves (owner, 30 Dec 2026: "it should auto save and open from that from next time"):
 *   GET / PUT <api>/design, one design for each owner login in walk-design.json / walk-new-cafe-design.json. The page keeps a
 *   copy in the browser too and goes on with that when this is not reachable. Calls between the owners: together.js.
 * - Two places since 27 Dec 2026 (owner: "make a new area on admin dashboard which will open this new cafe ... make a
 *   separate project for that"): PLACES below. Each has its own address, folder, files and versions; nothing is shared.
 * - A new version can come from the cloud (owner, 27 Dec 2026, "Yes"): POST /api/3d-inbox/<place> with the sending key. It
 *   only waits there: visitors and the owner go on seeing the old one until an owner presses "Show it" on the dashboard
 *   or the upload page. That press matters, because the scripts of the 3D page run inside the owner login. The key can do
 *   this one thing and nothing else, only its SHA-256 is kept (walk-key.json), and an owner makes or stops it on
 *   /admin/walk/upload. "Go back" shows the version before again.
 *   Since 30 Dec 2026 the same key also brings the furniture collection (furniture.js): pictures and facts, never scripts.
 * - walk.json / walk-new-cafe.json { current, previous, waiting: { version, files, bytes, at, note }, last: { the same for
 *   previous }, files, bytes, at, note }. Not in the website backups (the ZIP is the copy).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const EXTRA = {
  wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json; charset=utf-8', bin: 'application/octet-stream',
  ktx2: 'image/ktx2', hdr: 'application/octet-stream', avif: 'image/avif', mp3: 'audio/mpeg',
};
// The scene may load only its own files; it may not talk to any other site.
const CSP = "default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
const VERSION = /^[a-z0-9]{6,14}$/;
const LOOKS = ['choices', 'lights', 'people'];
const PLACES = [
  { id: 'walk', name: '3D cafe', tile: '3D cafe and garden', dir: 'walk', file: 'walk.json', page: '/admin/walk', api: '/api/admin/walk' },
  { id: 'new-cafe', name: 'New cafe in 3D', tile: 'New cafe in 3D', dir: 'walk-new-cafe', file: 'walk-new-cafe.json', page: '/admin/new-cafe', api: '/api/admin/new-cafe' },
];

module.exports = function walk(x) {
  const { app, express, Store, str, bad, admin, audit, who, DATA_DIR } = x;
  const small = express.json({ limit: '2kb' });
  const design = express.json({ limit: '300kb' });
  const rawZip = express.raw({ type: () => true, limit: '60mb' });
  const zipError = (err, req, res, next) => { // eslint-disable-line no-unused-vars
    const big = err && err.type === 'entity.too.large';
    res.status(big ? 413 : 400).json({ error: big ? 'That ZIP is too large (60 MB at most).' : 'The upload could not be read.' });
  };
  const when = (at) => new Date(at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const mb = (bytes) => `${((Number(bytes) || 0) / 1048576).toFixed(1)} MB`;

  /* ---------- the key that sends a new version from the cloud ---------- */
  const keyStore = new Store('walk-key.json', { hash: '', at: '', used: '' });
  const sha = (s) => crypto.createHash('sha256').update(s).digest();
  function sender(req, res, next) { // before the body is read, so that nobody without the key can send 60 MB here
    // "Authorization: Bearer <key>" is what the cloud's saved key sends by itself, so the owner fills in nothing but the key.
    const given = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const kept = Buffer.from(keyStore.get().hash || '', 'hex');
    if (given.length < 40 || given.length > 100 || kept.length !== 32 || !crypto.timingSafeEqual(kept, sha(given))) return res.status(401).json({ error: 'The sending key is missing or not right.' });
    next();
  }
  app.post('/api/admin/walk/key', admin, small, async (req, res) => {
    const on = Boolean(req.body && req.body.on === true);
    const key = on ? `pm3d_${crypto.randomBytes(32).toString('base64url')}` : '';
    await keyStore.set({ hash: on ? sha(key).toString('hex') : '', at: on ? new Date().toISOString() : '', used: '' });
    audit(who(req), on ? 'walk-key-made' : 'walk-key-stopped');
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, key });
  });

  function place(P) {
    const { safeParts, esc, plainPage, adminPage, zipData, planBundle } = require('./zip-site')({
      str, admin, what: P.name, kinds: 'html, js, css, 3D models, fonts, sound and pictures', back: P.tile,
      locked: `The ${P.name} is private.`, types: EXTRA,
    });
    const DIR = path.join(DATA_DIR, P.dir);
    fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
    const store = new Store(P.file, { current: '', previous: '' });
    const folder = (v) => path.join(DIR, `site-${v}`);
    const waiting = () => store.get().waiting || null;
    const known = (v) => { const d = store.get(); return VERSION.test(v) && (v === d.current || v === d.previous || Boolean(d.waiting && v === d.waiting.version)); };
    // Folders nothing points to any more (an upload that stopped half way, copies older than the previous one).
    function tidy() {
      for (const f of fs.readdirSync(DIR)) if (/^site-/.test(f) && !known(f.slice(5))) fs.rmSync(path.join(DIR, f), { recursive: true, force: true });
    }
    tidy();
    const there = (v) => Boolean(v) && fs.existsSync(path.join(folder(v), 'index.html'));
    const ready = () => there(store.get().current);
    const card = (d) => ({ files: d.files || 0, bytes: d.bytes || 0, at: d.at || '', note: d.note || '' });
    function state() {
      const d = store.get(), w = waiting();
      return {
        id: P.id, name: P.name, page: `${P.page}/`, now: ready() ? Object.assign({ version: d.current }, card(d)) : null,
        waiting: w && there(w.version) ? w : null,
        before: there(d.previous) ? Object.assign({ version: d.previous }, card(d.last || {})) : null,
      };
    }
    function pageHeaders(req, res, next) {
      res.set('Cache-Control', 'private, no-cache');
      res.set('X-Robots-Tag', 'noindex, nofollow');
      res.set('Cross-Origin-Resource-Policy', 'same-origin');
      next();
    }

    /* ---------- the page where the owner looks after the versions ---------- */
    const UPLOAD_JS = `
var API=${JSON.stringify(P.api)},PAGE=${JSON.stringify(`${P.page}/`)};
var f=document.getElementById('zip'),b=document.getElementById('go'),m=document.getElementById('msg');
function post(url,body,type){return fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':type||'application/json'},body:type?body:JSON.stringify(body)})
  .then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok)throw new Error(r.status===401?'Please log in to the admin again, then come back.':j.error||'That did not work. Please try again.');return j;});});}
function lost(e){return e instanceof TypeError?'It did not get through. Check the internet and try again.':e.message;}
b.addEventListener('click',function(){
  var file=f.files&&f.files[0];
  if(!file){m.textContent='Choose the ZIP file first.';return;}
  b.disabled=true;m.textContent='Uploading. Please keep this page open.';
  post(API+'/bundle',file,'application/zip').then(function(j){b.disabled=false;m.textContent='Done: '+j.files+' files are on the server. Opening it.';setTimeout(function(){location.href=PAGE;},1200);})
    .catch(function(e){b.disabled=false;m.textContent=lost(e);});
});
document.querySelectorAll('[data-do]').forEach(function(q){q.addEventListener('click',function(){
  q.disabled=true;
  post(API+'/'+q.dataset.do,{version:q.dataset.v}).then(function(){location.href=q.dataset.do==='drop'?location.pathname:PAGE;}).catch(function(e){q.disabled=false;m.textContent=lost(e);m.scrollIntoView({block:'center'});});
});});
var k=document.getElementById('key');
if(k)document.querySelectorAll('[data-key]').forEach(function(q){q.addEventListener('click',function(){
  if(q.dataset.sure&&!q.dataset.asked){q.dataset.asked='1';q.textContent=q.dataset.sure;return;}
  q.disabled=true;
  post('/api/admin/walk/key',{on:q.dataset.key==='on'}).then(function(j){
    if(!j.key){location.reload();return;}
    k.textContent='';
    var t=document.createElement('input');t.readOnly=true;t.value=j.key;t.className='key';t.setAttribute('aria-label','The sending key');
    var c=document.createElement('button');c.type='button';c.className='b';c.textContent='Copy the key';
    var n=document.createElement('p');n.textContent='It is shown only this once. Paste it in the project settings, not in a chat.';
    c.addEventListener('click',function(){t.select();(navigator.clipboard?navigator.clipboard.writeText(j.key):Promise.reject()).then(function(){c.textContent='Copied';},function(){c.textContent=document.execCommand('copy')?'Copied':'Select it and copy by hand';});});
    k.append(t,c,n);
  }).catch(function(e){q.disabled=false;m.textContent=lost(e);m.scrollIntoView({block:'center'});});
});});`;
    const about = (d) => `${esc(d.note || 'New version')} <small>(${d.files} files, ${mb(d.bytes)}, ${esc(when(d.at))})</small>`;
    function uploadPage(res) {
      const s = state(), k = keyStore.get();
      const parts = [`<p><a href="/admin">Admin</a></p><h1>${esc(P.name)}</h1>`];
      if (s.waiting) parts.push(`<section class="box"><h2>New version ready</h2><p>${about(s.waiting)}</p><button type="button" class="b" data-do="show" data-v="${s.waiting.version}">Show it</button><a class="b q" href="${P.page}/${s.waiting.version}/">Look first</a><button type="button" class="b q" data-do="drop" data-v="${s.waiting.version}">Remove it</button></section>`);
      parts.push(s.now ? `<p>Showing now: ${s.now.note ? about(s.now) : `${s.now.files} files, ${mb(s.now.bytes)}, put there ${esc(when(s.now.at))}.`}</p><a class="b${s.waiting ? ' q' : ''}" href="${P.page}/">Open the ${esc(P.name)}</a>`
        : `<p><strong>Nothing is showing here yet.</strong> Only owner logins will be able to open it.</p>`);
      if (s.before) parts.push(`<button type="button" class="b q" data-do="back" data-v="${s.before.version}">Go back to the version before</button>`);
      parts.push('<p id="msg" role="status" aria-live="polite"></p>');
      parts.push(`<details${s.now || s.waiting ? '' : ' open'}><summary>Upload a ZIP yourself</summary><input type="file" id="zip" accept=".zip,application/zip" aria-label="The ZIP file of the ${esc(P.name)}"><button type="button" class="b${s.now ? ' q' : ''}" id="go">Upload</button><p><small>It is shown at once. Only upload the ZIP made for this page: what is in it runs inside your owner login.</small></p></details>`);
      if (P.id === 'walk') {
        parts.push(`<details><summary>Sending new versions from the cloud: ${k.hash ? 'on' : 'off'}</summary><p>With this key Claude can send a new 3D version here, for this cafe and the new one. A 3D version changes nothing until you press Show it. The key also brings new pictures and prices to the Pick furniture page, which show at once. It cannot do anything else.</p>${k.hash ? `<p><small>Made ${esc(when(k.at))}. ${k.used ? `Last used ${esc(when(k.used))}.` : 'Not used yet.'}</small></p>` : ''}<div id="key"><button type="button" class="b${k.hash ? ' q' : ''}" data-key="on"${k.hash ? ' data-sure="Press again: the old key stops working"' : ''}>${k.hash ? 'Make a new key' : 'Make the key'}</button>${k.hash ? '<button type="button" class="b q" data-key="off" data-sure="Press again to stop it">Stop the key</button>' : ''}</div></details>`);
        parts.push('<p><a href="/admin/garden/">The earlier garden walkthrough and its notes</a></p>');
      }
      plainPage(res, 200, P.name, parts.join('\n'), UPLOAD_JS);
    }
    app.get(`${P.page}/upload`, pageHeaders, adminPage, (req, res) => uploadPage(res));
    app.get([P.page, `${P.page}/`], pageHeaders, adminPage, (req, res) => {
      if (ready()) return res.redirect(302, `${P.page}/${store.get().current}/`);
      if (waiting()) return res.redirect(302, `${P.page}/upload`);
      if (P.id === 'walk') return res.redirect(302, '/admin/garden/');
      plainPage(res, 200, P.name, '<p><a href="/admin">Admin</a></p><h1>The new cafe in 3D is being made</h1><p>It will open here when the first version is ready. Only owner logins can see it.</p>');
    });
    app.get(`${P.page}/:version/*`, pageHeaders, (req, res, next) => (req.params[0] ? admin(req, res, next) : adminPage(req, res, next)), async (req, res) => {
      const none = () => res.status(404).type('txt').send('Not found.');
      if (!known(req.params.version)) return req.params[0] ? none() : res.redirect(302, `${P.page}/`); // an old address: the newest one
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

    /* ---------- a ZIP comes in, or another version is chosen: one thing at a time ---------- */
    let busy = false;
    const alone = (work) => async (req, res) => {
      if (busy) return res.status(409).json({ error: 'Another change is going on. Please wait a moment.' });
      busy = true;
      try { await work(req, res); } finally { busy = false; }
    };
    const clean = () => { try { tidy(); } catch (e) { console.error(`${P.name}: old copy not removed:`, e.message); } };
    const keep = async (next) => { await store.set(next); clean(); };
    // Puts version v in front; the one that was there becomes "the version before".
    const shown = (old, v, info) => ({ current: v, previous: old.current || '', ...info, last: card(old) });
    const take = (cloud) => alone(async (req, res) => {
      if (!Buffer.isBuffer(req.body) || !req.body.length) return bad(res, `Choose the ZIP file of the ${P.name}.`);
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
        const info = { files: plan.length, bytes: total, at: new Date().toISOString(), note: cloud ? str(req.query.note, 120) : '' };
        // An upload by hand is shown at once, and a version that was waiting goes on waiting.
        await keep(cloud ? { ...old, waiting: { version, ...info } } : { ...shown(old, version, info), waiting: old.waiting || null });
        if (cloud) await keyStore.set({ ...keyStore.get(), used: info.at });
        audit(cloud ? 'cloud key' : who(req), cloud ? 'walk-sent' : 'walk-uploaded', `${P.id}: ${plan.length} files`);
        res.json({ ok: true, files: plan.length, bytes: total, ...(cloud ? { waiting: version } : {}) });
      } catch (e) {
        await fs.promises.rm(to, { recursive: true, force: true }).catch(() => {});
        const plain = e && /ZIP|part of the page|could not be read|too large|twice|packed/.test(e.message);
        if (!plain) console.error(`${P.name} upload failed:`, e && e.message);
        bad(res, plain ? e.message : 'That ZIP could not be put on the server. Please try again.');
      }
    });
    app.post(`${P.api}/bundle`, admin, rawZip, take(false), zipError);
    app.post(`/api/3d-inbox/${P.id}`, sender, rawZip, take(true), zipError);
    // The version comes with every press, so a press on an old page can never show something that arrived since.
    const choose = (what, work) => app.post(`${P.api}/${what}`, admin, small, alone(async (req, res) => {
      const v = String((req.body && req.body.version) || '');
      const next = VERSION.test(v) ? work(store.get(), v) : null;
      if (!next) return res.status(409).json({ error: 'This page is out of date. Reload it and press again.' });
      await keep(next);
      audit(who(req), `walk-${what}`, `${P.id}: ${v}`);
      res.json({ ok: true });
    }));
    choose('show', (d, v) => {
      if (!d.waiting || d.waiting.version !== v || !there(v)) return null;
      return { ...shown(d, v, card(d.waiting)), waiting: null };
    });
    choose('back', (d, v) => (d.previous === v && there(v) ? { ...shown(d, v, card(d.last || {})), waiting: d.waiting || null } : null));
    choose('drop', (d, v) => (d.waiting && d.waiting.version === v ? { ...d, waiting: null } : null));

    /* ---------- what each owner changed (chairs, colours, lamps, people), so that it is there next time, on any device ---------- */
    const looks = new Store(P.file.replace('.json', '-design.json'), {}, { soft: true });
    const mine = (req) => (req.session.owner ? String(req.session.owner.id) : 'main');
    const noStore = (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
    app.get(`${P.api}/design`, noStore, admin, (req, res) => {
      const d = looks.get()[mine(req)] || {};
      res.json({ who: mine(req), rev: d.rev || 0, at: d.at || 0, keys: d.keys || {} });
    });
    app.put(`${P.api}/design`, noStore, admin, design, async (req, res) => {
      const sent = req.body && req.body.keys;
      if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return bad(res, 'Nothing to save.');
      const id = mine(req), old = looks.get()[id] || {}, keys = { ...old.keys };
      for (const k of LOOKS) { // each one is a piece of JSON the page wrote; the server only keeps it
        if (sent[k] === undefined) continue;
        if (typeof sent[k] !== 'string' || sent[k].length > 200000) return bad(res, 'That could not be saved.');
        if (!sent[k]) { delete keys[k]; continue; }
        try { const o = JSON.parse(sent[k]); if (!o || typeof o !== 'object') throw new Error('not a look'); } catch { return bad(res, 'That could not be saved.'); }
        keys[k] = sent[k];
      }
      const next = { rev: (old.rev || 0) + 1, at: Date.now(), keys };
      await looks.set({ ...looks.get(), [id]: next });
      res.json({ ok: true, who: id, rev: next.rev, at: next.at });
    }, (err, req, res, next) => { // eslint-disable-line no-unused-vars
      res.status(err && err.type === 'entity.too.large' ? 413 : 400).json({ error: 'That could not be saved.' });
    });
    return state;
  }

  const states = PLACES.map(place);
  // For the dashboard: what is showing and what waits, for both places.
  app.get('/api/admin/walk/state', admin, (req, res) => { res.set('Cache-Control', 'private, no-store'); res.json({ places: states.map((s) => s()) }); });
  // The same key brings the pictures of the furniture page (furniture.js).
  return { sender, keyUsed: () => keyStore.set({ ...keyStore.get(), used: new Date().toISOString() }) };
};
