'use strict';
/* Pick furniture (30 Dec 2026): photos of real pieces, choose for one cafe or the other. No 3D here. Server: server/furniture.js */
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'icon') n.innerHTML = svg(v); else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter((c) => c != null && c !== false));
    return n;
  };
  // Lucide icons (design-kit)
  const PATHS = { left: 'm12 19-7-7 7-7M19 12H5', right: 'M5 12h14M12 5l7 7-7 7', check: 'M20 6 9 17l-5-5', plus: 'M5 12h14M12 5v14', x: 'M18 6 6 18M6 6l12 12', out: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[k]}"/></svg>`;
  const icon = (k) => { const s = el('span', { class: 'fu-i', icon: k }); return s; };

  const CAFES = [['new-cafe', 'Cave cafe'], ['walk', 'First cafe']];
  const KINDS = [['chair', 'Chairs'], ['stool', 'Stools'], ['table', 'Tables'], ['sofa', 'Sofas'], ['hang', 'Hanging lamps'], ['wlamp', 'Wall lamps'], ['lamp', 'Table and floor lamps'], ['mirror', 'Mirrors'], ['vase', 'Vases'], ['pot', 'Plant pots'], ['cushion', 'Cushions'], ['rug', 'Rugs'], ['decor', 'Decorations'], ['cafe', 'Real cafes']];
  const FROM = [['', 'From anywhere'], ['Nepal', 'Sold in Nepal'], ['India', 'Sold in India'], ['USA', 'Sold in the USA'], ['UK', 'Sold in the UK'], ['Designer', 'Designer shops']];
  const PLACE = { walk: '/admin/walk/', 'new-cafe': '/admin/new-cafe/' };
  const q = new URLSearchParams(location.search), from = PLACE[q.get('from')] ? q.get('from') : '';
  const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
  const S = { items: [], picks: {}, others: [], version: '', me: '', cafe: from || (PLACE[keep.get('pm_furniture_cafe')] ? keep.get('pm_furniture_cafe') : 'new-cafe'), kind: '', shop: '', mine: false, open: '', pic: 0, busy: new Set() };

  const by = (id) => S.items.find((i) => i.id === id);
  const chosen = (id) => (S.picks[S.cafe] || []).some((p) => p.id === id);
  const mine = () => (S.picks[S.cafe] || []).map((p) => by(p.id)).filter(Boolean);
  const alsoBy = (id) => S.others.filter((o) => (o.picks[S.cafe] || []).some((p) => p.id === id)).map((o) => o.name);
  const photo = (i, n = 0) => `/api/admin/furniture/photo/${S.version}/${i.photos[n].f}`;
  const kindName = (k) => (KINDS.find((x) => x[0] === k) || [])[1] || '';
  const cafeName = () => CAFES.find((c) => c[0] === S.cafe)[1];
  const money = (n, c) => (c === 'NPR' ? `Rs ${Math.round(n).toLocaleString('en-IN')}` : c === 'INR' ? `₹${Math.round(n).toLocaleString('en-IN')}` : new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n));
  const price = (i) => (i.price ? money(i.price.amount, i.price.currency) + (i.price.unit ? ` ${i.price.unit}` : '') : i.kind === 'cafe' ? '' : 'Price at the shop');
  const cm = (m) => Math.round(m * 100);
  const sizeOf = (i) => [i.w && `${cm(i.w)} wide`, i.d && `${cm(i.d)} deep`, i.h && `${cm(i.h)} high`].filter(Boolean).join(', ');
  const day = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');

  let sayT = 0;
  function say(t) {
    const n = $('#fu-say'), one = $('#fu-one'); (one.open ? one : document.body).append(n); // a dialog covers everything outside it
    n.textContent = t; n.classList.add('is-on'); clearTimeout(sayT); sayT = setTimeout(() => n.classList.remove('is-on'), 3200);
  }

  // What the 3D cafes read: the picks of this cafe, in the form agreed with them.
  function hand() {
    const when = new Map((S.picks[S.cafe] || []).map((p) => [p.id, p.at]));
    keep.set('pm_furniture_picks', JSON.stringify({ v: 1, for: S.cafe, picks: mine().map((i) => ({ id: i.id, kind: i.kind, name: i.name, shape: i.shape || '', img: photo(i), w: i.w || 0, d: i.d || 0, h: i.h || 0, at: when.get(i.id) })) }));
  }

  async function pick(id, cardButton) {
    const key = `${S.cafe}/${id}`; if (S.busy.has(key)) return;
    const cafe = S.cafe, on = !chosen(id), was = S.picks[cafe] || [];
    S.busy.add(key);
    S.picks = { ...S.picks, [cafe]: on ? [...was, { id, at: new Date().toISOString() }] : was.filter((p) => p.id !== id) };
    after(id, cardButton);
    let failed = '';
    try {
      const r = await fetch('/api/admin/furniture/pick', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cafe, id, on }) });
      if (!r.ok) failed = r.status === 401 ? 'Not saved. Please log in to the admin again.' : (await r.json().catch(() => ({}))).error || 'Not saved. Please try again.';
    } catch { failed = 'Not saved. Check the internet and try again.'; }
    S.busy.delete(key);
    if (failed) {
      const now = (S.picks[cafe] || []).filter((p) => p.id !== id), old = was.find((p) => p.id === id);
      S.picks = { ...S.picks, [cafe]: on ? now : [...now, old].sort((a, b) => (a.at < b.at ? -1 : 1)) };
      after(id); if (S.mine) paint(); say(failed);
    }
  }
  function after(id, cardButton) {
    hand(); top();
    if (S.mine && !cardButton) { /* the list is painted again when the photo closes */ } else if (S.mine) paint();
    for (const c of document.querySelectorAll(`[data-id="${CSS.escape(id)}"]`)) mark(c, id);
    const b = $('#fu-one .fu-choose'); if (b && S.open === id) chooseLook(b, id);
  }
  function mark(card, id) {
    const on = chosen(id); card.classList.toggle('is-on', on);
    const b = card.querySelector('.fu-tick'); b.setAttribute('aria-pressed', String(on)); b.innerHTML = svg(on ? 'check' : 'plus'); b.title = on ? 'Take it off the list' : `Choose for the ${cafeName()}`;
  }

  /* ---------- top and kinds ---------- */
  function top() {
    const b = $('#fu-back'); b.href = from ? PLACE[from] : '/admin'; b.replaceChildren(icon('left'), el('span', {}, from ? 'Back to the 3D cafe' : 'Admin'));
    $('#fu-cafe').replaceChildren(...CAFES.map(([id, name]) => el('button', { type: 'button', 'aria-pressed': String(S.cafe === id), onclick: () => { if (S.cafe === id) return; S.cafe = id; keep.set('pm_furniture_cafe', id); hand(); top(); paint(); } }, name)));
    const n = mine().length, m = $('#fu-mine'); m.setAttribute('aria-pressed', String(S.mine));
    m.replaceChildren(S.mine ? 'See everything' : 'Chosen', S.mine ? '' : el('b', {}, String(n)));
  }
  function kinds() {
    const has = KINDS.filter(([k]) => S.items.some((i) => i.kind === k)), nav = $('#fu-kinds'); nav.hidden = S.mine || !S.items.length;
    const chip = (k, name) => el('button', { type: 'button', 'aria-pressed': String(S.kind === k), onclick: (e) => { S.kind = k; kinds(); paint(); scrollTo(0, 0); const on = $('#fu-kinds [aria-pressed="true"]'); on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest', inline: 'center' }); e.preventDefault(); } }, name);
    const places = FROM.filter(([v]) => !v || S.items.some((i) => i.from === v));
    const pick = el('select', { 'aria-label': 'Where it is sold', onchange: (e) => { S.shop = e.target.value; paint(); } }, places.map(([v, t]) => el('option', { value: v, selected: v === S.shop }, t)));
    const at = nav.querySelector('.fu-chips')?.scrollLeft || 0;
    nav.replaceChildren(el('div', { class: 'fu-chips' }, chip('', 'All'), has.map(([k, n]) => chip(k, n))), places.length > 2 ? pick : '');
    nav.querySelector('.fu-chips').scrollLeft = at;
  }

  /* ---------- the wall of photos ---------- */
  const shown = () => S.items.filter((i) => (!S.kind || i.kind === S.kind) && (!S.shop || i.from === S.shop));
  // "All" goes round the kinds, so that the first screen is not only chairs.
  function mixed(list) {
    if (S.kind) return list; const by_ = new Map(); list.forEach((i) => by_.set(i.kind, [...(by_.get(i.kind) || []), i]));
    const out = [], rows = [...by_.values()]; for (let n = 0; out.length < list.length; n++) for (const r of rows) if (r[n]) out.push(r[n]); return out;
  }
  let order = [];
  function card(i) {
    const p = i.photos[0], also = alsoBy(i.id);
    const c = el('article', { class: 'fu-card', 'data-id': i.id },
      el('button', { type: 'button', class: 'fu-open', 'aria-label': `Look at ${i.name}`, onclick: () => open(i.id) },
        el('img', { src: photo(i), width: p.w, height: p.h, alt: '', loading: 'lazy', decoding: 'async' })),
      el('button', { type: 'button', class: 'fu-tick', 'aria-label': `Choose ${i.name}`, onclick: (e) => pick(i.id, e.currentTarget) }),
      el('div', { class: 'fu-cap' }, S.mine ? el('p', {}, kindName(i.kind)) : '', el('h3', {}, i.name), el('p', {}, [(i.shop || i.maker || '').split(',')[0], price(i).replace(/ /g, '\u00a0')].filter(Boolean).join(' · ')), also.length ? el('p', { class: 'fu-also' }, `${also.join(' and ')} chose this`) : ''));
    mark(c, i.id); return c;
  }
  function wall(list) {
    const box = el('div', { class: 'fu-wall' }), width = $('#fu-main').clientWidth, n = width < 560 ? 2 : width < 900 ? 3 : width < 1250 ? 4 : 5;
    const cols = Array.from({ length: Math.min(n, Math.max(list.length, 2)) }, () => ({ h: 0, n: el('div', { class: 'fu-col' }) }));
    for (const i of list) { const c = cols.reduce((a, b) => (b.h < a.h - .01 ? b : a)); c.h += i.photos[0].h / i.photos[0].w + .34; c.n.append(card(i)); }
    box.append(...cols.map((c) => c.n)); return box;
  }
  function paint() {
    const main = $('#fu-main'); main.classList.toggle('is-mine', S.mine); kinds();
    document.title = `${S.mine ? 'Chosen' : 'Pick furniture'} | Pick Me Cafe admin`; $('#fu-title').textContent = S.mine ? 'Chosen' : 'Pick furniture';
    if (!S.items.length) { order = []; main.replaceChildren(el('p', { class: 'fu-word' }, 'The first pieces are on their way. They will show here.')); return; }
    if (S.mine) {
      const list = mine(); order = KINDS.flatMap(([k]) => list.filter((i) => i.kind === k));
      main.replaceChildren(list.length ? el('div', { class: 'fu-row' }, order.map(card))
        : el('div', { class: 'fu-word' }, el('p', {}, `Nothing chosen for the ${cafeName()} yet.`), el('button', { type: 'button', class: 'fu-choose', onclick: () => { S.mine = false; top(); paint(); } }, 'Look at everything')));
      return;
    }
    order = mixed(shown());
    main.replaceChildren(order.length ? wall(order) : el('div', { class: 'fu-word' }, el('p', {}, 'Nothing of this kind is sold there.'), el('button', { type: 'button', class: 'fu-choose', onclick: () => { S.shop = ''; paint(); } }, 'Show it from anywhere')));
  }

  /* ---------- one piece, large ---------- */
  const one = $('#fu-one');
  function chooseLook(b, id) { const on = chosen(id); b.setAttribute('aria-pressed', String(on)); b.replaceChildren(icon(on ? 'check' : 'plus'), on ? `Chosen for the ${cafeName()}` : `Choose for the ${cafeName()}`); }
  function open(id) { const first = !one.open; S.open = id; S.pic = 0; if (first) { history.pushState({ fu: 1 }, ''); one.showModal(); document.documentElement.classList.add('is-open'); } big(); }
  function big(focus) {
    const i = by(S.open), at = order.indexOf(i), p = i.photos[S.pic], also = alsoBy(i.id), sz = sizeOf(i);
    const go = (d) => { const n = order[(at + d + order.length) % order.length]; if (n) { S.open = n.id; S.pic = 0; big(d < 0 ? '.fu-prev' : '.fu-next'); } };
    one.go = go;
    const choose = el('button', { type: 'button', class: 'fu-choose', onclick: () => pick(i.id) }); chooseLook(choose, i.id);
    one.replaceChildren(
      el('div', { class: 'fu-photo' }, el('img', { src: photo(i, S.pic), width: p.w, height: p.h, alt: `${i.name}, photo ${S.pic + 1}` })),
      el('div', { class: 'fu-side' },
        el('div', { class: 'fu-steps' }, el('button', { type: 'button', class: 'fu-prev', 'aria-label': 'The one before', title: 'The one before', onclick: () => go(-1), disabled: order.length < 2 }, icon('left')), el('button', { type: 'button', class: 'fu-next', 'aria-label': 'The next one', title: 'The next one', onclick: () => go(1), disabled: order.length < 2 }, icon('right')), el('button', { type: 'button', class: 'fu-x', 'aria-label': 'Close', title: 'Close', onclick: () => history.back() }, icon('x'))),
        el('p', { class: 'fu-kind' }, kindName(i.kind)), el('h2', { id: 'fu-name' }, i.name),
        price(i) ? el('p', { class: 'fu-price' }, price(i)) : '',
        i.price ? el('p', { class: 'fu-small' }, [i.price.currency === 'INR' && `About ${money(i.price.amount * 1.6, 'NPR')} before transport and customs.`, day(i.price.seen) && `Price seen on ${day(i.price.seen)}.`].filter(Boolean).join(' ')) : '',
        i.about ? el('p', { class: 'fu-about' }, i.about) : '',
        el('dl', {}, [[i.kind === 'cafe' ? 'Designed by' : 'Made by', i.maker], [i.kind === 'cafe' ? 'Seen on' : 'Shop', i.shop && i.shop !== i.maker ? i.shop : ''], ['Size', sz && `${sz} (cm)`], ['In 3D', i.kind === 'cafe' ? '' : i.shape ? 'A similar shape can be placed in the 3D cafe' : 'Not in the 3D cafe yet'], ['Also liked by', also.join(', ')]].filter((r) => r[1]).map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))),
        i.photos.length > 1 ? el('div', { class: 'fu-thumbs' }, i.photos.map((t, n) => el('button', { type: 'button', 'aria-label': `Photo ${n + 1}`, 'aria-current': n === S.pic ? 'true' : null, onclick: () => { S.pic = n; big(`.fu-thumbs button:nth-child(${n + 1})`); } }, el('img', { src: photo(i, n), alt: '', loading: 'lazy' })))) : '',
        el('div', { class: 'fu-do' }, choose, i.url ? el('a', { class: 'fu-link', href: i.url, target: '_blank', rel: 'noopener noreferrer' }, i.kind === 'cafe' ? 'See the whole cafe' : 'See it at the shop', icon('out')) : '')));
    one.scrollTop = 0; (focus ? one.querySelector(focus) : choose).focus({ preventScroll: true });
    const next = order[(at + 1) % order.length]; if (next) new Image().src = photo(next);
  }
  function shut() { const id = S.open; S.open = ''; document.body.append($('#fu-say')); one.close(); one.replaceChildren(); document.documentElement.classList.remove('is-open'); if (S.mine) paint(); document.querySelector(`[data-id="${CSS.escape(id)}"] .fu-open`)?.focus({ preventScroll: true }); }
  one.addEventListener('cancel', (e) => { e.preventDefault(); history.back(); });
  one.addEventListener('click', (e) => { if (e.target === one) history.back(); });
  addEventListener('popstate', () => { if (one.open) shut(); });
  addEventListener('keydown', (e) => { if (!one.open || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowLeft') one.go(-1); else if (e.key === 'ArrowRight') one.go(1); });
  $('#fu-mine').addEventListener('click', () => { S.mine = !S.mine; top(); paint(); scrollTo(0, 0); });
  let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; if (S.items.length && !S.mine) paint(); } });

  async function load() {
    try {
      const r = await fetch('/api/admin/furniture', { credentials: 'same-origin', cache: 'no-store' });
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) throw new Error('no answer');
      Object.assign(S, await r.json());
    } catch {
      $('#fu-main').replaceChildren(el('div', { class: 'fu-word' }, el('p', {}, 'The collection did not open. Check the internet.'), el('button', { type: 'button', class: 'fu-choose', onclick: load }, 'Try again'))); return;
    }
    hand(); top(); paint();
  }
  top(); load();
})();
