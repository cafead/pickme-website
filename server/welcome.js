'use strict';
/*
 * Version 25 (23 Dec 2026): /welcome, the page for the website's Facebook ad (the app's ad keeps pointing to /app, which
 * sends phones straight to their store). One light page with live prices: order a cake, see the menu, call, WhatsApp,
 * directions, the app last. It counts visits and taps per day (visits.json): numbers only, no cookies, no names, no
 * addresses. Admin > Sales shows them.
 */
const TAPS = ['view', 'cake', 'item', 'menu', 'call', 'whatsapp', 'map', 'app', 'order'];
const BOT = /bot|crawl|spider|facebookexternalhit|facebookcatalog|preview|slurp|lighthouse|headless|curl|wget|python/i;

module.exports = function welcome(x) {
  const { app, Store, json, limit, content, admin, NP_OFFSET, isOpen, closedNotice, ways, siteBase, t12 } = x;
  const book = new Store('visits.json', { days: {} });
  let dirty = false;
  const today = () => new Date(Date.now() + NP_OFFSET).toISOString().slice(0, 10);
  function count(page, what) {
    const days = book.get().days;
    const d = today();
    if (!days[d]) { days[d] = {}; Object.keys(days).sort().slice(0, -400).forEach((k) => delete days[k]); }
    const p = days[d][page] || (days[d][page] = {});
    p[what] = (p[what] || 0) + 1;
    dirty = true;
  }
  const save = () => { if (!dirty) return Promise.resolve(); dirty = false; return book.set(book.get()); };
  setInterval(save, 15e3).unref();
  process.once('SIGTERM', () => { const end = () => process.exit(0); save().then(end, end); });

  app.post('/api/tap', limit('tap', 200, 15 * 60e3), json, (req, res) => {
    const w = String((req.body || {}).w || '');
    if (TAPS.includes(w) && w !== 'order' && !BOT.test(req.get('user-agent') || '')) count('welcome', w);
    res.status(204).end();
  });
  // The app's ad: /app, counted by the store the phone is sent to.
  const appLink = (req, to) => { if (!BOT.test(req.get('user-agent') || '')) count('app', to); };
  const ordered = () => count('welcome', 'order');
  app.get('/api/admin/visits', admin, (req, res) => {
    const ok = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
    const from = ok(req.query.from) ? req.query.from : today();
    const to = ok(req.query.to) ? req.query.to : today();
    const rows = Object.entries(book.get().days).filter(([d]) => d >= from && d <= to).sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, v]) => ({ day, welcome: v.welcome || {}, app: v.app || {} }));
    res.json({ from, to, rows });
  });

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const rs = (n) => `Rs.\u00a0${Number(n || 0).toLocaleString('en-IN')}`;
  const small = (u, w) => {
    const s = String(u || '');
    if (/^\/uploads\//.test(s)) return `${s.split('?')[0]}?w=${w}`;
    if (/^https:\/\/images\.unsplash\.com\//.test(s)) return `${s.split('?')[0]}?auto=format&fit=crop&w=${w}&q=70`;
    return /^(https:\/\/|\/(?!\/))/.test(s) ? s : '';
  };
  function things(c) {
    const cakes = []; const drinks = [];
    const photos = (c.cake || {}).photos || {};
    for (const g of (c.menu || {}).categories || []) {
      if (g.hidden) continue;
      for (const it of g.items || []) {
        if (it.hidden || it.available === false) continue;
        const prices = (it.prices || []).filter((p) => Number(p.price) > 0 && !p.hidden);
        const whole = prices.filter((p) => p.whole);
        const image = photos[it.id] || it.image || '';
        const own = /^\/uploads\//.test(image) ? 1 : 0;
        if (whole.length && image) cakes.push({ name: it.name, image, own, price: Math.min(...whole.map((p) => Number(p.price))) });
        else if (!whole.length && prices.length && image && ['iced-coffee', 'hot-coffee', 'mocktails', 'shakes-lattes'].includes(g.id)) drinks.push({ name: it.name, image, own, group: g.id, price: Math.min(...prices.map((p) => Number(p.price))) });
      }
    }
    // Photos of our own first; the two drinks come from different parts of the menu.
    const own = (a, b) => b.own - a.own;
    cakes.sort(own); drinks.sort(own);
    const two = drinks.slice(0, 1).concat(drinks.filter((d) => d.group !== (drinks[0] || {}).group).slice(0, 1));
    return { cakes: cakes.slice(0, 4), drinks: two, from: cakes.length ? Math.min(...cakes.map((k) => k.price)) : 0 };
  }

  app.get(['/welcome', '/welcome/'], (req, res) => {
    const c = content.get();
    const b = c.brand || {};
    const p = c.payment || {};
    const t = c.theme || {};
    const { cakes, drinks, from } = things(c);
    const open = isOpen();
    const shut = closedNotice();
    const base = siteBase(req);
    const hours = Number((c.cake || {}).noticeHours) || 4;
    const photo = small((c.cake || {}).image || (cakes[0] || {}).image, 960);
    const deliv = ways().delivery ? `, or delivered in Hetauda from ${rs(p.deliveryFee)}` : '';
    const wa = String(b.whatsapp || b.phone || '').replace(/\D/g, '').replace(/^(?=9\d{9}$)/, '977');
    const map = /^https:\/\//.test((c.visit || {}).mapLink || '') ? c.visit.mapLink : '';
    const font = (v, d) => (/^[A-Za-z0-9 ]{2,40}$/.test(v || '') ? v : d);
    const fd = font(t.fontDisplay, 'Marcellus'); const fb = font(t.fontBody, 'Jost');
    const card = (it, kind) => `<a class="k" href="${kind === 'cake' ? '/cake' : '/menu'}" data-w="item"><img src="${esc(small(it.image, 480))}" alt="" width="320" height="320" loading="lazy"><b>${esc(it.name)}</b><span>${kind === 'cake' ? 'Whole cake from ' : 'From '}${rs(it.price)}</span></a>`;
    const desc = `Whole cakes for birthdays with ${hours} hours' notice, coffee and mocktails. ${b.address || ''}.`;
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cakes and coffee in Hetauda | ${esc(b.name)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="noindex"><link rel="canonical" href="${esc(base)}/">
<meta property="og:title" content="Cakes and coffee in Hetauda"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(base)}/welcome">${photo ? `<meta property="og:image" content="${esc(photo.startsWith('/') ? base + photo : photo)}">` : ''}
<meta name="theme-color" content="#FBF6EE"><link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${fd.replace(/ /g, '+')}&family=${fb.replace(/ /g, '+')}:wght@400;500;600&display=swap">
<style>
*{box-sizing:border-box}body{margin:0;background:#FBF6EE;color:#3B2A1A;font:16px/1.5 "${fb}","Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}
a{color:inherit;text-decoration:none}main{max-width:560px;margin:0 auto;padding:0 16px 40px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0}
header img{height:44px;width:auto;display:block}.st{font-size:14px;color:#6F5B48;text-align:right}.st b{display:block;font-weight:600;color:${open ? '#2E6B3A' : '#8A3B22'}}
h1,h2{font-family:"${fd}",Georgia,serif;font-weight:400;line-height:1.15;margin:0;text-wrap:balance}h1{font-size:32px;margin:16px 0 6px}h2{font-size:23px;margin:34px 0 12px}
.top{border-radius:18px;overflow:hidden;background:#EFE4CF;aspect-ratio:4/3}.top img{width:100%;height:100%;object-fit:cover;display:block}
p{margin:0 0 14px;color:#6F5B48}
.go{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:999px;padding:12px 22px;font-weight:600;font-size:17px;border:1.5px solid #8C6A2E;color:#6E511F;margin:0 0 10px;text-align:center}
.go.main{background:#8C6A2E;color:#fff}.go:active{transform:translateY(1px)}a:focus-visible{outline:3px solid #C4A265;outline-offset:3px}
.g{display:grid;grid-template-columns:1fr 1fr;gap:18px 12px}.k img{width:100%;aspect-ratio:1;height:auto;object-fit:cover;border-radius:16px;display:block;background:#EFE4CF}.k b{display:block;font-weight:600;margin-top:8px;line-height:1.25}.k span{font-size:15px;color:#6F5B48}
.c{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}.c a{border:1px solid #DCCBA8;border-radius:14px;min-height:52px;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:15px;background:#FFFDF9}
.note{border-top:1px solid #E6D8BC;padding-top:14px;margin-top:22px}.app{display:block;padding:12px 0;font-weight:600;color:#6E511F;text-decoration:underline;text-underline-offset:3px}
@media(min-width:820px){main{max-width:920px}.first{display:grid;grid-template-columns:1.1fr 1fr;gap:36px;align-items:center}h1{font-size:44px}.g{grid-template-columns:repeat(4,1fr)}.g.two{grid-template-columns:repeat(4,1fr)}}
</style></head><body><main>
<header><a href="/" aria-label="${esc(b.name)}"><img src="/img/pickme-logo.svg" alt="${esc(b.name)}"></a><p class="st" style="margin:0"><b>${open ? 'Open now' : shut ? 'Closed today' : 'Closed now'}</b>${open ? `until ${esc(t12(b.close || '20:00'))}` : esc(b.hoursText || '')}</p></header>
<div class="first"><div class="top">${photo ? `<img src="${esc(photo)}" alt="A cake from ${esc(b.name)}" width="960" height="720" fetchpriority="high">` : ''}</div>
<div><h1>Cakes and coffee in Hetauda</h1><p>Birthday and party cakes, freshly made. Ready in ${hours} hours. Pick up free${esc(deliv)}.</p>
<a class="go main" href="/cake" data-w="cake">Order a cake${from ? ` · from ${rs(from)}` : ''}</a><a class="go" href="/menu" data-w="menu">See the full menu</a></div></div>
${cakes.length ? `<h2>Whole cakes</h2><div class="g">${cakes.map((k) => card(k, 'cake')).join('')}</div>` : ''}
${drinks.length ? `<h2>From the coffee bar</h2><div class="g two">${drinks.map((k) => card(k, 'drink')).join('')}</div>` : ''}
<h2>Ask us, or come by</h2><p>${esc(b.address || '')}<br>${esc(b.hoursText || '')}</p>
<div class="c"><a href="tel:${esc(String(b.phone || '').replace(/[^\d+]/g, ''))}" data-w="call">Call</a><a href="https://wa.me/${esc(wa)}" data-w="whatsapp" target="_blank" rel="noopener">WhatsApp</a>${map ? `<a href="${esc(map)}" data-w="map" target="_blank" rel="noopener">Directions</a>` : ''}</div>
<div class="note"><a class="app" href="/app?from=welcome" data-w="app">Get the Pick Me app</a></div>
</main><script>
(function(){function t(w){try{navigator.sendBeacon('/api/tap',new Blob([JSON.stringify({w:w})],{type:'application/json'}))}catch(e){}}
try{if(!sessionStorage.getItem('pm_from')){sessionStorage.setItem('pm_from','welcome');t('view')}}catch(e){t('view')}
document.addEventListener('click',function(e){var a=e.target.closest('[data-w]');if(a)t(a.getAttribute('data-w'))})})();
</script></body></html>`);
  });
  return { count, appLink, ordered, book };
};
