/* Pick Me Cafe: Luxury Homepage Redesign (luxury-redesign branch).
 * Matches the editorial rhythm, 3D showcase, parallax ingredients, turntable item switch,
 * frosted glass item card, ingredient breakdown shelf, smooth sliding photo strip,
 * golden-hour evening scene with offers sign-up, and slim 4-column footer.
 * Uses live /api/content items, prices, cart/extras, booking modal, and admin inline edits. */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  // Cut-out product images generated from Pick Me Cafe's existing menu photos (transparent PNGs in /img/cutouts/).
  const CUTOUTS = {
    'iced-coffee-pick-me-double-shot-on-ice': '/img/cutouts/iced-latte.png',
    'iced-coffee-iced-latte': '/img/cutouts/cafe-latte.png',
    'cheesecake-blueberry-cheese-cake': '/img/cutouts/blueberry-cheesecake.png',
    'cheesecake-strawberry-cheese-cake': '/img/cutouts/strawberry-cheesecake.png',
    'hot-coffee-cappuccino': '/img/cutouts/cappuccino.png',
    'hot-coffee-espresso': '/img/cutouts/espresso.png',
    'shakes-lattes-hot-chocolate': '/img/cutouts/hot-chocolate.png',
    'cakes-pastries-dark-chocolate-truffle-cake': '/img/cutouts/chocolate-truffle.png',
  };

  // Bespoke transparent SVG ingredient cut-out placeholders (warm ivory, espresso, gold, cinnamon, cocoa, berry tones).
  // Replace any of these with a real transparent-background PNG URL when ready.
  const ING_SVG = {
    beans: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <g transform="rotate(-18 46 58)">
        <ellipse cx="46" cy="58" rx="28" ry="20" fill="#4A2F1D"/>
        <ellipse cx="44" cy="54" rx="24" ry="15" fill="#68432A"/>
        <path d="M22 57c12-4 28 5 46-1" stroke="#2D1B10" stroke-width="3.2" stroke-linecap="round"/>
      </g>
      <g transform="rotate(26 94 42)">
        <ellipse cx="94" cy="42" rx="23" ry="16" fill="#3B2416"/>
        <ellipse cx="92" cy="39" rx="19" ry="12" fill="#5A3923"/>
        <path d="M74 42c10 3 22-4 38 1" stroke="#24150C" stroke-width="2.8" stroke-linecap="round"/>
      </g>
      <g transform="rotate(8 86 84)">
        <ellipse cx="86" cy="84" rx="19" ry="13" fill="#5C3B24"/>
        <ellipse cx="85" cy="81" rx="15" ry="9" fill="#7A5033"/>
        <path d="M70 84c9-2 19 3 31 0" stroke="#2F1C10" stroke-width="2.4" stroke-linecap="round"/>
      </g>
    </svg>`,
    cinnamon: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <g transform="rotate(-24 68 62)">
        <rect x="18" y="42" width="96" height="19" rx="9" fill="#8D532B"/>
        <rect x="20" y="44" width="92" height="7" rx="3.5" fill="#AE6F42"/>
        <circle cx="110" cy="51.5" r="7.5" fill="#633719"/>
        <circle cx="110" cy="51.5" r="3.8" fill="#B67A4B"/>
      </g>
      <g transform="rotate(14 74 74)">
        <rect x="24" y="64" width="88" height="17" rx="8.5" fill="#7A4421"/>
        <rect x="26" y="66" width="84" height="6" rx="3" fill="#9E6035"/>
        <circle cx="28" cy="72.5" r="6.8" fill="#522B12"/>
        <circle cx="28" cy="72.5" r="3.4" fill="#A86B3E"/>
      </g>
    </svg>`,
    milk: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <path d="M22 74c8-26 32-38 56-26 16 8 22 24 38 14 6-4 11 4 5 11-12 14-30 23-54 22-24-1-50-7-45-21z" fill="#FFFDF9" stroke="#DFC8A4" stroke-width="2"/>
      <path d="M30 72c9-18 28-26 46-17 13 6 19 15 30 13-11 11-28 17-46 16-16-1-28-4-30-12z" fill="#EFE1C9"/>
      <circle cx="30" cy="36" r="6" fill="#FFFDF9" stroke="#DFC8A4" stroke-width="1.5"/>
      <circle cx="110" cy="34" r="4.5" fill="#FFFDF9" stroke="#DFC8A4" stroke-width="1.5"/>
      <circle cx="96" cy="24" r="3" fill="#EFE1C9"/>
    </svg>`,
    cocoa: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <ellipse cx="68" cy="78" rx="44" ry="18" fill="#5A3722"/>
      <path d="M32 76c10-22 26-34 38-34s28 12 36 34c-12 9-62 9-74 0z" fill="#73472C"/>
      <path d="M46 66c8-14 16-21 24-21s16 7 22 21c-10 4-36 4-46 0z" fill="#8A5738"/>
      <circle cx="44" cy="38" r="3.5" fill="#6F452B"/>
      <circle cx="96" cy="34" r="4.5" fill="#5A3722"/>
      <circle cx="108" cy="52" r="2.8" fill="#7D4F32"/>
      <circle cx="28" cy="56" r="3" fill="#5A3722"/>
    </svg>`,
    blueberry: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <circle cx="52" cy="64" r="24" fill="#493346"/>
      <circle cx="46" cy="56" r="14" fill="#64485F" opacity=".6"/>
      <path d="M44 41l4-5 4 4 5-3-1 5z" fill="#2E1E2B"/>
      <circle cx="88" cy="70" r="20" fill="#3D293A"/>
      <circle cx="83" cy="64" r="11" fill="#5A3F56" opacity=".6"/>
      <path d="M82 51l3-4 4 3 4-2-1 4z" fill="#261724"/>
      <circle cx="72" cy="38" r="15" fill="#573D53"/>
      <circle cx="68" cy="33" r="8" fill="#755570" opacity=".55"/>
    </svg>`,
    cream: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <path d="M26 78c4-18 22-30 44-32 18-2 36 8 44 24 4 9-8 18-44 20-34 2-46-2-44-12z" fill="#FFFDF9"/>
      <path d="M44 56c8-18 20-32 28-32 4 0 2 14 14 20 10 5 18 14 16 24-12 8-48 8-58-12z" fill="#F9EFE0"/>
      <path d="M54 58c8-10 22-14 34-6" stroke="#EAD7B8" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
    vanilla: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <path d="M22 86c28-14 62-36 90-62" stroke="#3B2516" stroke-width="7" stroke-linecap="round"/>
      <path d="M30 96c28-12 64-32 94-56" stroke="#4F3320" stroke-width="6" stroke-linecap="round"/>
      <g transform="translate(52 44)">
        <ellipse cx="0" cy="-16" rx="9" ry="16" fill="#FFFDF9"/>
        <ellipse cx="15" cy="-4" rx="16" ry="9" transform="rotate(14 15 -4)" fill="#FBF2E1"/>
        <ellipse cx="-15" cy="-4" rx="16" ry="9" transform="rotate(-14 -15 -4)" fill="#FBF2E1"/>
        <ellipse cx="9" cy="13" rx="9" ry="15" transform="rotate(-24 9 13)" fill="#FFFDF9"/>
        <ellipse cx="-9" cy="13" rx="9" ry="15" transform="rotate(24 -9 13)" fill="#FFFDF9"/>
        <circle cx="0" cy="0" r="6" fill="#D4AC5D"/>
      </g>
    </svg>`,
    strawberry: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <path d="M46 34c18-6 36 8 34 28-2 22-24 40-36 38-14-2-26-22-22-42 3-14 12-20 24-24z" fill="#A93C32"/>
      <path d="M52 38c10-2 20 8 18 22-2 14-14 26-22 25" fill="#C65548" opacity=".55"/>
      <path d="M40 28c6 4 14 4 20 0-4 6-6 10-10 11-4-1-6-5-10-11z" fill="#8C6A2E"/>
      <circle cx="42" cy="54" r="1.8" fill="#F6DFB7"/><circle cx="56" cy="52" r="1.8" fill="#F6DFB7"/>
      <circle cx="48" cy="68" r="1.8" fill="#F6DFB7"/><circle cx="62" cy="64" r="1.8" fill="#F6DFB7"/>
      <path d="M90 48c14-4 26 8 24 22-2 16-18 28-27 27-10-1-18-16-15-30 2-10 8-16 18-19z" fill="#923128"/>
    </svg>`,
    caramel: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <path d="M22 68c16-24 38-28 54-12 16 16 32 8 42-10 6-10 12 2 6 16-10 22-34 30-54 14-18-14-34-10-44 6-5 8-9-6-4-14z" fill="#C48A34"/>
      <path d="M30 65c14-18 32-20 46-7 13 12 26 7 35-5-9 14-27 19-42 7-14-11-28-8-39 5z" fill="#E3B664"/>
    </svg>`,
    crema: `<svg viewBox="0 0 140 120" fill="none" aria-hidden="true">
      <ellipse cx="70" cy="64" rx="44" ry="26" fill="#7A4924"/>
      <ellipse cx="70" cy="60" rx="34" ry="18" fill="#B57B3D"/>
      <ellipse cx="64" cy="57" rx="18" ry="8" fill="#D9A866" opacity=".8"/>
      <circle cx="24" cy="40" r="5" fill="#9A622E"/>
      <circle cx="116" cy="44" r="4" fill="#B57B3D"/>
    </svg>`,
  };

  // Curated hero & ingredient-shelf showcase recipes mapped to real menu items in content.menu.categories.
  const SHOWCASE_RECIPES = [
    {
      id: 'iced-coffee-pick-me-double-shot-on-ice',
      fallbackName: 'Pick Me Double Shot on Ice',
      subtitle: 'House Special Iced Coffee',
      notes: 'Double espresso · Chilled milk · Cocoa dust',
      ing: [
        { key: 'beans', label: 'ROASTED BEANS' },
        { key: 'milk', label: 'SILKY MILK' },
        { key: 'cinnamon', label: 'WARM SPICE' },
      ],
      heroFloat: [
        { key: 'beans', label: 'Roasted beans', depth: 0.28, pos: 'tl' },
        { key: 'cinnamon', label: 'Ceylon cinnamon', depth: -0.22, pos: 'tr' },
        { key: 'milk', label: 'Creamy milk', depth: 0.18, pos: 'bl' },
        { key: 'cocoa', label: 'Fine cocoa', depth: -0.3, pos: 'br' },
      ],
    },
    {
      id: 'cheesecake-blueberry-cheese-cake',
      fallbackName: 'Blueberry Cheese Cake',
      subtitle: 'Signature Baked Cheesecake',
      notes: 'Wild blueberries · Whipped cream cheese · Biscuit crust',
      ing: [
        { key: 'blueberry', label: 'WILD BLUEBERRY' },
        { key: 'cream', label: 'CREAM CHEESE' },
        { key: 'vanilla', label: 'MADAGASCAR VANILLA' },
      ],
      heroFloat: [
        { key: 'blueberry', label: 'Wild blueberries', depth: 0.24, pos: 'tl' },
        { key: 'cream', label: 'Whipped cream cheese', depth: -0.2, pos: 'tr' },
        { key: 'vanilla', label: 'Vanilla pod', depth: 0.3, pos: 'bl' },
        { key: 'caramel', label: 'Golden crust', depth: -0.18, pos: 'br' },
      ],
    },
    {
      id: 'iced-coffee-iced-latte',
      fallbackName: 'Iced Latte',
      subtitle: 'Chilled Espresso & Milk',
      notes: 'Velvet espresso · Cold milk swirl · Crystal ice',
      ing: [
        { key: 'crema', label: 'ESPRESSO CREMA' },
        { key: 'milk', label: 'CHILLED MILK' },
        { key: 'caramel', label: 'CARAMEL NOTE' },
      ],
      heroFloat: [
        { key: 'crema', label: 'Golden crema', depth: 0.22, pos: 'tl' },
        { key: 'milk', label: 'Cold milk swirl', depth: -0.26, pos: 'tr' },
        { key: 'beans', label: 'Arabica roast', depth: 0.18, pos: 'bl' },
        { key: 'vanilla', label: 'Sweet vanilla', depth: -0.22, pos: 'br' },
      ],
    },
    {
      id: 'hot-coffee-cappuccino',
      fallbackName: 'Cappuccino',
      subtitle: 'Classic Morning Pour',
      notes: 'Rich espresso · Microfoam · Cocoa dusting',
      ing: [
        { key: 'beans', label: 'DARK ROAST' },
        { key: 'milk', label: 'MICROFOAM' },
        { key: 'cocoa', label: 'COCOA DUST' },
      ],
      heroFloat: [
        { key: 'beans', label: 'Freshly ground', depth: 0.25, pos: 'tl' },
        { key: 'milk', label: 'Velvet microfoam', depth: -0.18, pos: 'tr' },
        { key: 'cocoa', label: 'Cocoa dust', depth: 0.28, pos: 'bl' },
        { key: 'cinnamon', label: 'Cinnamon stick', depth: -0.24, pos: 'br' },
      ],
    },
    {
      id: 'shakes-lattes-hot-chocolate',
      fallbackName: 'Hot Chocolate',
      subtitle: 'Slow-Melted Cocoa',
      notes: 'Dark cocoa · Steamed milk · Warm vanilla',
      ing: [
        { key: 'cocoa', label: 'DARK COCOA' },
        { key: 'milk', label: 'STEAMED MILK' },
        { key: 'cinnamon', label: 'CINNAMON BARK' },
      ],
      heroFloat: [
        { key: 'cocoa', label: 'Rich cocoa', depth: 0.26, pos: 'tl' },
        { key: 'milk', label: 'Steamed milk', depth: -0.22, pos: 'tr' },
        { key: 'cinnamon', label: 'Cinnamon', depth: 0.2, pos: 'bl' },
        { key: 'cream', label: 'Sweet cream', depth: -0.26, pos: 'br' },
      ],
    },
    {
      id: 'cakes-pastries-dark-chocolate-truffle-cake',
      fallbackName: 'Dark Chocolate Truffle Cake',
      subtitle: 'Celebration Layer Cake',
      notes: 'Velvet ganache · Cocoa sponge · Berry glaze',
      ing: [
        { key: 'cocoa', label: 'DARK GANACHE' },
        { key: 'cream', label: 'WHIPPED CREAM' },
        { key: 'strawberry', label: 'BERRY GLAZE' },
      ],
      heroFloat: [
        { key: 'cocoa', label: 'Dark ganache', depth: 0.24, pos: 'tl' },
        { key: 'strawberry', label: 'Berry finish', depth: -0.2, pos: 'tr' },
        { key: 'cream', label: 'Soft cream', depth: 0.22, pos: 'bl' },
        { key: 'vanilla', label: 'Vanilla sponge', depth: -0.24, pos: 'br' },
      ],
    },
  ];

  const STATE = {
    heroIdx: 0,
    shelfIdx: 0,
    items: [],
    raf: 0,
    cleanups: [],
  };

  function resolveItems(c) {
    const all = [];
    for (const g of (c.menu && c.menu.categories) || []) {
      if (g.hidden) continue;
      for (const it of g.items || []) {
        if (it.hidden) continue;
        all.push({ it, g });
      }
    }
    const resolved = SHOWCASE_RECIPES.map((rec) => {
      const hit = all.find((x) => x.it.id === rec.id)
        || all.find((x) => x.it.name.toLowerCase() === rec.fallbackName.toLowerCase());
      if (!hit) return null;
      const prices = (hit.it.prices || []).filter((p) => Number(p.price) > 0);
      if (!prices.length) return null;
      // Pick the first non-whole price for quick add (slice / regular), else first price.
      const chosenPrice = prices.find((p) => !p.whole) || prices[0];
      return {
        id: hit.it.id,
        name: hit.it.name,
        groupName: hit.g.name,
        subtitle: rec.subtitle,
        notes: hit.it.desc || rec.notes,
        label: chosenPrice.label || '',
        price: Number(chosenPrice.price),
        whole: Boolean(chosenPrice.whole),
        available: hit.it.available !== false && !hit.it.soldOut,
        soldOut: Boolean(hit.it.soldOut),
        image: CUTOUTS[hit.it.id] || hit.it.image || (c.hero && c.hero.image) || '',
        isCutout: Boolean(CUTOUTS[hit.it.id]),
        ing: rec.ing,
        heroFloat: rec.heroFloat,
      };
    }).filter(Boolean);

    if (resolved.length) return resolved;
    // Fallback if owner renamed all default items in admin.
    return all.slice(0, 6).map(({ it, g }, idx) => {
      const prices = (it.prices || []).filter((p) => Number(p.price) > 0);
      const p = prices.find((x) => !x.whole) || prices[0] || { label: '', price: 0 };
      const rec = SHOWCASE_RECIPES[idx % SHOWCASE_RECIPES.length];
      return {
        id: it.id,
        name: it.name,
        groupName: g.name,
        subtitle: g.name,
        notes: it.desc || rec.notes,
        label: p.label || '',
        price: Number(p.price || 0),
        whole: Boolean(p.whole),
        available: it.available !== false && !it.soldOut,
        soldOut: Boolean(it.soldOut),
        image: CUTOUTS[it.id] || it.image || (c.hero && c.hero.image) || '',
        isCutout: Boolean(CUTOUTS[it.id]),
        ing: rec.ing,
        heroFloat: rec.heroFloat,
      };
    });
  }

  function gatherPhotos(c, H) {
    const out = [];
    const push = (src, cap, tag) => {
      if (!src || !H.safeUrl(src)) return;
      if (out.some((x) => x.src === src)) return;
      out.push({ src, cap: cap || '', tag: tag || '' });
    };
    for (const im of ((c.gallery && c.gallery.images) || [])) push(im.image, im.caption, im.tag);
    for (const al of (H.liveAlbums ? H.liveAlbums(c) : [])) {
      for (const p of al.photos || []) push(p.image, al.title, 'Guest moment');
    }
    for (const card of ((c.highlights && c.highlights.cards) || [])) push(card.image, card.title, 'Pick Me');
    push(c.story && c.story.image, 'Inside Pick Me Cafe', 'Sigreni');
    push(c.booking && c.booking.image, 'Evening tables', 'Hetauda-12');
    return out;
  }

  function socialUrl(c, type, fallback) {
    const hit = (c.social || []).find((s) => s.type === type && s.show !== false && /^https?:\/\//i.test(s.url || ''));
    return hit ? hit.url : fallback;
  }

  function priceLine(item, rs) {
    if (!item || !item.price) return item ? item.groupName : '';
    return `${item.label ? item.label.toUpperCase() + ' · ' : ''}${rs(item.price)}`;
  }

  function renderHero(c, H, items) {
    const { esc, ed, rs, ICON, hrefFor, visible, isOpen, closure } = H;
    const n = items.length;
    const idx = ((STATE.heroIdx % n) + n) % n;
    STATE.heroIdx = idx;
    const cur = items[idx];
    const prev = items[(idx - 1 + n) % n];
    const next = items[(idx + 1) % n];
    const open = isOpen(c);
    const h = c.hero || {};
    const headline = h.luxuryHeadline || 'SLOW MORNINGS, GOOD COFFEE';
    const words = headline.split(/\s+/);
    const half = Math.ceil(words.length / 2);
    const line1 = words.slice(0, half).join(' ');
    const line2 = words.slice(half).join(' ');

    return `<section id="hero" class="lux-hero" aria-label="Featured Pick Me Cafe">
      <div class="lux-hero-sky" aria-hidden="true">
        <div class="lux-sunbeam"></div>
      </div>

      <div class="lux-hero-stage" id="lux-hero-stage">
        <div class="lux-hero-eyebrow">
          <span class="lux-dot ${open ? 'is-on' : ''}"></span>
          <span>${open ? 'Open now' : (closure(c) ? 'Closed today' : 'Closed now')} · <span${ed('brand.hoursText')}>${esc(c.brand.hoursText)}</span></span>
          <span class="lux-sep" aria-hidden="true">·</span>
          <span${ed('brand.address')}>Sigreni, Hetauda-12</span>
        </div>

        <h1 class="lux-hero-bg-title" aria-label="${esc(headline)}">
          <span>${esc(line1)}</span>
          ${line2 ? `<span>${esc(line2)}</span>` : ''}
        </h1>

        <div class="lux-floats" id="lux-floats" aria-hidden="true">
          ${(cur.heroFloat || []).map((f) => `<div class="lux-float lux-float--${f.pos}" data-depth="${f.depth}">
            <div class="lux-float-art">${ING_SVG[f.key] || ING_SVG.beans}</div>
            <span class="lux-float-tag">${esc(f.label)}</span>
          </div>`).join('')}
        </div>

        <div class="lux-stage-trio" id="lux-stage-trio">
          ${n > 1 ? `<button type="button" class="lux-flank lux-flank--prev" data-act="lux-hero-step" data-d="-1" aria-label="Previous featured item: ${esc(prev.name)}">
            <img src="${esc(prev.image)}" alt="" class="${prev.isCutout ? 'is-cutout' : 'is-framed'}" loading="eager" decoding="async">
          </button>` : ''}

          <div class="lux-centerpiece" id="lux-centerpiece">
            <div class="lux-stand-item" id="lux-stand-item">
              <img src="${esc(cur.image)}" alt="${esc(cur.name)}" class="lux-main-img ${cur.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">
              <div class="lux-reflection" aria-hidden="true">
                <img src="${esc(cur.image)}" alt="" class="${cur.isCutout ? 'is-cutout' : 'is-framed'}">
              </div>
            </div>
            <div class="lux-pedestal-shadow" aria-hidden="true"></div>
          </div>

          ${n > 1 ? `<button type="button" class="lux-flank lux-flank--next" data-act="lux-hero-step" data-d="1" aria-label="Next featured item: ${esc(next.name)}">
            <img src="${esc(next.image)}" alt="" class="${next.isCutout ? 'is-cutout' : 'is-framed'}" loading="eager" decoding="async">
          </button>` : ''}
        </div>

        <div class="lux-surface" aria-hidden="true"></div>

        <article class="lux-glass-card" id="lux-glass-card" aria-live="polite">
          <div class="lux-glass-shine" aria-hidden="true"></div>
          <div class="lux-glass-meta">
            <span class="lux-glass-kicker">${esc(cur.subtitle)}</span>
            <span class="lux-glass-price">${esc(priceLine(cur, rs))}</span>
          </div>
          <div class="lux-glass-mid">
            <button type="button" class="lux-arrow" data-act="lux-hero-step" data-d="-1" aria-label="Previous item">${ICON.left}</button>
            <div class="lux-glass-copy">
              <h2>${esc(cur.name)}</h2>
              <p>${esc(cur.notes)}</p>
            </div>
            <button type="button" class="lux-arrow" data-act="lux-hero-step" data-d="1" aria-label="Next item">${ICON.right}</button>
          </div>
          <div class="lux-glass-actions">
            ${cur.available
              ? `<button type="button" class="lux-add-btn" data-act="lux-add" data-item="${esc(cur.id)}" data-label="${esc(cur.label)}" data-whole="${cur.whole ? '1' : ''}">
                  <span>${cur.whole ? 'Pre-order cake' : 'Add to order'}</span>${ICON.bag}
                </button>`
              : `<span class="lux-soldout">${cur.soldOut ? 'Sold out today' : 'Not available today'}</span>`}
            ${visible(c, 'menu') ? `<a class="lux-menu-link" href="${esc(hrefFor(c, 'menu'))}">Full menu ${ICON.arrow}</a>` : ''}
          </div>
        </article>
      </div>
    </section>`;
  }

  function renderIngredientsSection(c, H, items) {
    const { esc, rs, ICON } = H;
    const n = items.length;
    const idx = ((STATE.shelfIdx % n) + n) % n;
    STATE.shelfIdx = idx;
    const cur = items[idx];

    return `<section id="highlights" class="lux-sec lux-craft lux-reveal">
      <div class="lux-wrap">
        <header class="lux-head">
          <p class="lux-eyebrow">What goes in</p>
          <h2>Real things in every cup</h2>
          <p class="lux-sub">No shortcuts or artificial syrups. Every pour and slice is made from real ingredients you can see.</p>
        </header>

        <div class="lux-craft-stage" id="lux-craft-stage">
          <div class="lux-craft-aura" aria-hidden="true"></div>

          <div class="lux-craft-center" id="lux-craft-center">
            <div class="lux-craft-product">
              <img src="${esc(cur.image)}" alt="${esc(cur.name)}" class="${cur.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">
            </div>
            <div class="lux-craft-info">
              <p class="lux-craft-cat">${esc(cur.groupName)}</p>
              <h3>${esc(cur.name)}</h3>
              <p class="lux-craft-price">${esc(priceLine(cur, rs))}</p>
              ${cur.available
                ? `<button type="button" class="lux-chip-add" data-act="lux-add" data-item="${esc(cur.id)}" data-label="${esc(cur.label)}" data-whole="${cur.whole ? '1' : ''}">
                    <span>${cur.whole ? 'Pre-order' : 'Add to order'}</span><i>+</i>
                  </button>`
                : `<span class="lux-soldout">${cur.soldOut ? 'Sold out today' : 'Not available today'}</span>`}
            </div>
          </div>

          <div class="lux-craft-ings" aria-label="Ingredients">
            ${(cur.ing || []).slice(0, 3).map((ing, k) => `<div class="lux-ing lux-ing--${k + 1}">
              <div class="lux-ing-art">${ING_SVG[ing.key] || ING_SVG.beans}</div>
              <span class="lux-ing-label">${esc(ing.label)}</span>
            </div>`).join('')}
          </div>
        </div>

        <div class="lux-shelf-wrap">
          <div class="lux-shelf" role="tablist" aria-label="Choose a drink or cake to inspect">
            ${items.map((it, i) => `<button type="button" role="tab" aria-selected="${i === idx}" class="lux-thumb${i === idx ? ' is-on' : ''}" data-act="lux-shelf" data-i="${i}" aria-label="${esc(it.name)}">
              <span class="lux-thumb-pic"><img src="${esc(it.image)}" alt="" class="${it.isCutout ? 'is-cutout' : 'is-framed'}" loading="lazy" decoding="async"></span>
              <span class="lux-thumb-name">${esc(it.name)}</span>
              <i class="lux-thumb-dot" aria-hidden="true"></i>
            </button>`).join('')}
          </div>
          <div class="lux-shelf-ledge" aria-hidden="true"></div>
        </div>
      </div>
    </section>`;
  }

  function renderPhotoStrip(c, H) {
    const { esc, ed, ICON } = H;
    const photos = gatherPhotos(c, H);
    if (!photos.length) return '';
    H.setGroup('luxuryStrip', photos);
    const makeCards = (eager) => photos.map((ph, i) => `<button type="button" class="lux-strip-card" data-act="zoom" data-group="luxuryStrip" data-i="${i}" aria-label="Open photo: ${esc(ph.cap || 'Pick Me Cafe')}">
      <span class="lux-strip-pic"><img src="${esc(ph.src)}" alt="${esc(ph.cap || 'Pick Me Cafe')}" ${eager ? 'loading="eager"' : 'loading="lazy"'} decoding="async"></span>
      <span class="lux-strip-cap">
        ${ph.tag ? `<small>${esc(ph.tag)}</small>` : ''}
        <strong>${esc(ph.cap || 'Pick Me Cafe')}</strong>
      </span>
      <span class="lux-strip-ig" aria-hidden="true">${ICON.instagram}</span>
    </button>`).join('');

    return `<section id="gallery" class="lux-sec lux-strip-sec lux-reveal">
      <div class="lux-wrap lux-strip-head">
        <div>
          <p class="lux-eyebrow">At our tables &amp; beyond</p>
          <h2>Where our cups ended up</h2>
        </div>
        <p class="lux-strip-lede">A quiet morning in Sigreni, a slice shared after class, an iced latte on a warm afternoon in Hetauda.</p>
      </div>
      <div class="lux-strip-viewport" id="lux-strip-viewport">
        <div class="lux-strip-track" id="lux-strip-track">
          <div class="lux-strip-set">${makeCards(true)}</div>
          <div class="lux-strip-set" aria-hidden="true">${makeCards(false)}</div>
        </div>
      </div>
      <div class="lux-wrap lux-strip-foot">
        <a class="lux-text-link" href="/gallery">See full gallery ${ICON.arrow}</a>
        <a class="lux-text-link" href="${esc(socialUrl(c, 'instagram', 'https://www.instagram.com/pickme.cafe2026'))}" target="_blank" rel="noopener">@pickme.cafe2026 ${ICON.arrow}</a>
      </div>
    </section>`;
  }

  function renderEveningSection(c, H, items) {
    const { esc, ed, ICON, safeUrl, hrefFor, visible } = H;
    const s = c.story || {};
    const img = safeUrl(s.image) || safeUrl(c.booking && c.booking.image) || safeUrl(c.hero && c.hero.image);
    const mapHref = safeUrl(c.visit && c.visit.mapLink) || 'https://maps.app.goo.gl/FLCbKPk2KrxUKMND6';
    const lineup = items.slice(0, 4);

    return `<section id="story" class="lux-sec lux-evening lux-reveal">
      <div class="lux-wrap lux-evening-grid">
        <div class="lux-evening-copy">
          <p class="lux-script" ${ed('story.script')}>Golden hour in Sigreni</p>
          <h2${ed('story.title')}>Evening at the cafe</h2>
          <p class="lux-evening-story" ${ed('story.text')}>${esc(s.text || 'A cosy place in Sigreni where coffee, cake and ice cream come together. Come to relax, to celebrate, or just for a slice of cheesecake.')}</p>

          <dl class="lux-evening-facts">
            <div>
              <dt>${ICON.clock}<span>Hours</span></dt>
              <dd${ed('brand.hoursText')}>${esc(c.brand.hoursText || '7 AM to 8 PM, every day')}</dd>
            </div>
            <div>
              <dt>${ICON.pin}<span>Address</span></dt>
              <dd><a href="${esc(mapHref)}" target="_blank" rel="noopener"><span${ed('brand.address')}>${esc(c.brand.address || 'Sigreni, Hetauda-12, Makawanpur, Nepal')}</span></a></dd>
            </div>
          </dl>

          <form class="lux-offers" id="lux-offers-form" novalidate>
            <label for="lux-offer-in" class="lux-offers-label">Golden hour offers &amp; seasonal cake drops</label>
            <div class="lux-offers-row">
              <input id="lux-offer-in" name="contact" type="text" maxlength="80" placeholder="Your phone or email" autocomplete="email" required>
              <button type="submit" class="lux-offers-btn"><span>Join</span>${ICON.arrow}</button>
            </div>
            <p class="lux-offers-msg" id="lux-offers-msg" role="status" aria-live="polite"></p>
          </form>

          <div class="lux-evening-links">
            ${visible(c, 'booking') ? `<button type="button" class="lux-btn-soft" data-act="lux-book">${ICON.calendar}<span>Book a table</span></button>` : ''}
            ${visible(c, 'cake') ? `<a class="lux-btn-soft" href="${esc(hrefFor(c, 'cake'))}">${ICON.cake}<span>Pre-order a cake</span></a>` : ''}
            <a class="lux-btn-soft" href="/app">${ICON.download}<span>Get the app</span></a>
          </div>
        </div>

        <div class="lux-evening-visual">
          <div class="lux-evening-frame">
            ${img ? `<img src="${esc(img)}" alt="Golden hour at ${esc(c.brand.name)}" loading="eager" decoding="async">` : ''}
            <div class="lux-evening-glow" aria-hidden="true"></div>
            <div class="lux-evening-bench" aria-hidden="true">
              ${lineup.map((it) => `<span class="lux-bench-cup"><img src="${esc(it.image)}" alt="" class="${it.isCutout ? 'is-cutout' : 'is-framed'}" loading="lazy"></span>`).join('')}
            </div>
          </div>
          <p class="lux-evening-note"><span class="lux-ital">Good food, good mood</span> · Open until 8 PM every evening</p>
        </div>
      </div>
    </section>`;
  }

  function renderFooter(c, H) {
    const { esc, ed, ICON, waLink, hrefFor, visible, jobOn, appFootLinks } = H;
    const igUrl = socialUrl(c, 'instagram', 'https://www.instagram.com/pickme.cafe2026');
    const ttUrl = socialUrl(c, 'tiktok', 'https://www.tiktok.com/@pickme7461');
    const waUrl = waLink(c, 'Hello ' + c.brand.name);
    const mapHref = H.safeUrl(c.visit && c.visit.mapLink) || 'https://maps.app.goo.gl/FLCbKPk2KrxUKMND6';
    const phoneDigits = String(c.brand.phone || '9768578666').replace(/\D/g, '');

    return `<footer class="lux-foot">
      <div class="lux-wrap lux-foot-grid">
        <div class="lux-foot-brand">
          <a class="lux-foot-logo" href="#hero">
            ${c.brand.logo ? `<img src="${esc(c.brand.logo)}" alt="" width="36" height="36">` : ''}
            <span${ed('brand.name')}>${esc(c.brand.name)}</span>
          </a>
          <p class="lux-foot-blurb">Warm coffee, baked cheesecake, celebration cakes and handmade mocktails in Sigreni, Hetauda-12. Open 7 AM to 8 PM every day.</p>
          <div class="lux-foot-socials">
            <a class="lux-soc-pill" href="${esc(igUrl)}" target="_blank" rel="noopener" aria-label="Instagram @pickme.cafe2026">${ICON.instagram}<span>@pickme.cafe2026</span></a>
            <a class="lux-soc-pill" href="${esc(ttUrl)}" target="_blank" rel="noopener" aria-label="TikTok @pickme7461">${ICON.tiktok}<span>@pickme7461</span></a>
            <a class="lux-soc-pill" href="${esc(waUrl)}" target="_blank" rel="noopener" aria-label="WhatsApp 9768578666">${ICON.whatsapp}<span>${esc(c.brand.phone || '9768578666')}</span></a>
          </div>
        </div>

        <div class="lux-foot-col">
          <h3>Menu</h3>
          <ul>
            <li><a href="/menu#tab-hot-coffee">Hot Coffee</a></li>
            <li><a href="/menu#tab-iced-coffee">Iced Coffee</a></li>
            <li><a href="/menu#tab-cheesecake">Cheesecake</a></li>
            <li><a href="/menu#tab-mocktails">Mocktails</a></li>
            <li><a href="/menu#tab-cakes-pastries">Cakes &amp; Pastries</a></li>
          </ul>
        </div>

        <div class="lux-foot-col">
          <h3>Order</h3>
          <ul>
            <li><a href="${esc(hrefFor(c, 'menu'))}">Order Online</a></li>
            ${visible(c, 'cake') ? `<li><a href="${esc(hrefFor(c, 'cake'))}">Pre-order a Cake</a></li>` : ''}
            ${visible(c, 'booking') ? `<li><button type="button" class="lux-foot-btn" data-act="lux-book">Book a Table</button></li>` : ''}
            <li><button type="button" class="lux-foot-btn" data-act="cart">Your Order</button></li>
            <li><a href="/app">Get the App</a></li>
          </ul>
        </div>

        <div class="lux-foot-col">
          <h3>Visit</h3>
          <ul>
            <li><a href="${esc(mapHref)}" target="_blank" rel="noopener">Sigreni, Hetauda-12</a></li>
            <li><span>7 AM to 8 PM Daily</span></li>
            <li><a href="tel:${esc(phoneDigits)}">Call ${esc(c.brand.phone || '9768578666')}</a></li>
            <li><a href="/gallery">Gallery</a></li>
            ${visible(c, 'school') ? `<li><a href="/school">${esc((c.school && c.school.title) || 'Barista School')}</a></li>` : ''}
          </ul>
        </div>

        <div class="lux-foot-col">
          <h3>Help</h3>
          <ul>
            <li><button type="button" class="lux-foot-btn" data-act="cafechat">Chat with Us</button></li>
            <li><a href="${esc(waUrl)}" target="_blank" rel="noopener">WhatsApp ${esc(c.brand.phone || '9768578666')}</a></li>
            <li><button type="button" class="lux-foot-btn" data-act="account">Account &amp; Points</button></li>
            ${jobOn(c) ? `<li><button type="button" class="lux-foot-btn" data-act="job">${esc((c.jobs && c.jobs.title) || 'Work at Pick Me')}</button></li>` : ''}
            <li><a href="/privacy">Privacy Policy</a></li>
          </ul>
        </div>
      </div>

      <div class="lux-wrap lux-foot-base">
        <p>${ICON.heart} <span${ed('footer.line')}>${esc((c.footer && c.footer.line) || 'Coffee. Cakes. Icecream.')}</span>${c.footer && c.footer.note ? ` · <span${ed('footer.note')}>${esc(c.footer.note)}</span>` : ''}</p>
        <div class="lux-foot-meta">
          <span>${appFootLinks(c)}<a href="/privacy">Privacy</a></span>
          <button type="button" class="lock-btn" data-act="lock" aria-label="Staff login: tap twice">${ICON.lock}</button>
        </div>
      </div>
    </footer>`;
  }

  function renderHome(c, H) {
    STATE.items = resolveItems(c);
    STATE.helpers = H;
    return [
      renderHero(c, H, STATE.items),
      renderIngredientsSection(c, H, STATE.items),
      renderPhotoStrip(c, H),
      renderEveningSection(c, H, STATE.items),
    ].join('');
  }

  function swapHeroItem(nextIdx, dir) {
    const items = STATE.items;
    const H = STATE.helpers;
    if (!items.length || !H) return;
    const n = items.length;
    STATE.heroIdx = ((nextIdx % n) + n) % n;
    const cur = items[STATE.heroIdx];
    const prev = items[(STATE.heroIdx - 1 + n) % n];
    const next = items[(STATE.heroIdx + 1) % n];

    const stand = $('#lux-stand-item');
    const card = $('#lux-glass-card');
    const floats = $('#lux-floats');
    const prevBtn = $('.lux-flank--prev');
    const nextBtn = $('.lux-flank--next');

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const apply = () => {
      if (stand) {
        stand.innerHTML = `<img src="${H.esc(cur.image)}" alt="${H.esc(cur.name)}" class="lux-main-img ${cur.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">
          <div class="lux-reflection" aria-hidden="true"><img src="${H.esc(cur.image)}" alt="" class="${cur.isCutout ? 'is-cutout' : 'is-framed'}"></div>`;
      }
      if (prevBtn) {
        prevBtn.setAttribute('aria-label', `Previous featured item: ${prev.name}`);
        prevBtn.innerHTML = `<img src="${H.esc(prev.image)}" alt="" class="${prev.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">`;
      }
      if (nextBtn) {
        nextBtn.setAttribute('aria-label', `Next featured item: ${next.name}`);
        nextBtn.innerHTML = `<img src="${H.esc(next.image)}" alt="" class="${next.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">`;
      }
      if (floats) {
        floats.innerHTML = (cur.heroFloat || []).map((f) => `<div class="lux-float lux-float--${f.pos} is-entering" data-depth="${f.depth}">
          <div class="lux-float-art">${ING_SVG[f.key] || ING_SVG.beans}</div>
          <span class="lux-float-tag">${H.esc(f.label)}</span>
        </div>`).join('');
        requestAnimationFrame(() => $$('.lux-float.is-entering', floats).forEach((el) => el.classList.remove('is-entering')));
      }
      if (card) {
        $('.lux-glass-kicker', card).textContent = cur.subtitle;
        $('.lux-glass-price', card).textContent = priceLine(cur, H.rs);
        $('.lux-glass-copy h2', card).textContent = cur.name;
        $('.lux-glass-copy p', card).textContent = cur.notes;
        const actWrap = $('.lux-glass-actions', card);
        const menuUrl = H.visible(S_C(), 'menu') ? H.hrefFor(S_C(), 'menu') : '';
        actWrap.innerHTML = `${cur.available
          ? `<button type="button" class="lux-add-btn" data-act="lux-add" data-item="${H.esc(cur.id)}" data-label="${H.esc(cur.label)}" data-whole="${cur.whole ? '1' : ''}">
              <span>${cur.whole ? 'Pre-order cake' : 'Add to order'}</span>${H.ICON.bag}
            </button>`
          : `<span class="lux-soldout">${cur.soldOut ? 'Sold out today' : 'Not available today'}</span>`}
          ${menuUrl ? `<a class="lux-menu-link" href="${H.esc(menuUrl)}">Full menu ${H.ICON.arrow}</a>` : ''}`;
      }
    };

    if (reduce || !stand) { apply(); return; }
    stand.classList.remove('is-turning-in-l', 'is-turning-in-r', 'is-turning-out-l', 'is-turning-out-r');
    stand.classList.add(dir >= 0 ? 'is-turning-out-l' : 'is-turning-out-r');
    setTimeout(() => {
      apply();
      stand.classList.remove('is-turning-out-l', 'is-turning-out-r');
      stand.classList.add(dir >= 0 ? 'is-turning-in-r' : 'is-turning-in-l');
      setTimeout(() => stand.classList.remove('is-turning-in-l', 'is-turning-in-r'), 480);
    }, 200);
  }

  function swapShelfItem(nextIdx) {
    const items = STATE.items;
    const H = STATE.helpers;
    if (!items.length || !H) return;
    const n = items.length;
    const prevIdx = STATE.shelfIdx;
    STATE.shelfIdx = ((nextIdx % n) + n) % n;
    const cur = items[STATE.shelfIdx];
    const dir = STATE.shelfIdx >= prevIdx ? 1 : -1;

    const stage = $('#lux-craft-stage');
    const center = $('#lux-craft-center');
    const ings = $('.lux-craft-ings', stage);
    $$('.lux-thumb').forEach((b, i) => {
      const on = i === STATE.shelfIdx;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on);
    });

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const apply = () => {
      if (center) {
        center.innerHTML = `<div class="lux-craft-product">
            <img src="${H.esc(cur.image)}" alt="${H.esc(cur.name)}" class="${cur.isCutout ? 'is-cutout' : 'is-framed'}" decoding="async">
          </div>
          <div class="lux-craft-info">
            <p class="lux-craft-cat">${H.esc(cur.groupName)}</p>
            <h3>${H.esc(cur.name)}</h3>
            <p class="lux-craft-price">${H.esc(priceLine(cur, H.rs))}</p>
            ${cur.available
              ? `<button type="button" class="lux-chip-add" data-act="lux-add" data-item="${H.esc(cur.id)}" data-label="${H.esc(cur.label)}" data-whole="${cur.whole ? '1' : ''}">
                  <span>${cur.whole ? 'Pre-order' : 'Add to order'}</span><i>+</i>
                </button>`
              : `<span class="lux-soldout">${cur.soldOut ? 'Sold out today' : 'Not available today'}</span>`}
          </div>`;
      }
      if (ings) {
        ings.innerHTML = (cur.ing || []).slice(0, 3).map((ing, k) => `<div class="lux-ing lux-ing--${k + 1} is-entering">
          <div class="lux-ing-art">${ING_SVG[ing.key] || ING_SVG.beans}</div>
          <span class="lux-ing-label">${H.esc(ing.label)}</span>
        </div>`).join('');
        requestAnimationFrame(() => $$('.lux-ing.is-entering', ings).forEach((el) => el.classList.remove('is-entering')));
      }
    };

    if (reduce || !center) { apply(); return; }
    center.classList.add(dir >= 0 ? 'is-turning-out-l' : 'is-turning-out-r');
    setTimeout(() => {
      apply();
      center.classList.remove('is-turning-out-l', 'is-turning-out-r');
      center.classList.add(dir >= 0 ? 'is-turning-in-r' : 'is-turning-in-l');
      setTimeout(() => center.classList.remove('is-turning-in-l', 'is-turning-in-r'), 480);
    }, 180);
  }

  let _cRef = null;
  const S_C = () => _cRef || {};

  function unmount() {
    if (STATE.raf) { cancelAnimationFrame(STATE.raf); STATE.raf = 0; }
    while (STATE.cleanups.length) {
      try { STATE.cleanups.pop()(); } catch (e) { /* ignore */ }
    }
  }

  function mount(c) {
    unmount();
    _cRef = c;

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const net = navigator.connection;
    const lowMem = (navigator.deviceMemory && navigator.deviceMemory < 2) || (net && net.saveData);
    const mobile = matchMedia('(max-width: 820px)').matches;
    const desktopFine = matchMedia('(pointer: fine) and (min-width: 821px)').matches;

    document.documentElement.classList.toggle('lux-reduce', reduce);
    document.documentElement.classList.toggle('lux-lite', Boolean(mobile || lowMem));

    // 1. Section smooth fade, rise & scale-in on scroll
    const reveals = $$('.lux-reveal');
    if (reduce || !('IntersectionObserver' in window)) {
      reveals.forEach((el) => el.classList.add('is-in'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      reveals.forEach((el) => io.observe(el));
      STATE.cleanups.push(() => io.disconnect());
    }

    // 2. Offers sign-up form in "Evening at the cafe"
    const offersForm = $('#lux-offers-form');
    if (offersForm) {
      const onSubmit = async (e) => {
        e.preventDefault();
        const inp = $('#lux-offer-in', offersForm);
        const msg = $('#lux-offers-msg', offersForm);
        const btn = $('button[type="submit"]', offersForm);
        const val = String((inp && inp.value) || '').trim();
        if (!val || (!/@/.test(val) && val.replace(/\D/g, '').length < 7)) {
          if (msg) { msg.textContent = 'Please enter a valid phone number or email.'; msg.classList.add('is-err'); }
          if (inp) inp.focus();
          return;
        }
        if (msg) { msg.textContent = ''; msg.classList.remove('is-err'); }
        if (btn) btn.disabled = true;
        try {
          const digits = val.replace(/\D/g, '');
          const isPhone = !/@/.test(val) && digits.length >= 7;
          const r = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'Offers sign-up',
              phone: isPhone ? val : '',
              text: `Offers & golden-hour specials sign-up: ${val}`,
            }),
          });
          if (!r.ok) throw new Error('Could not save right now. Please try WhatsApp.');
          offersForm.reset();
          if (msg) msg.textContent = 'You are on the list for golden-hour offers and new cake drops.';
        } catch (err) {
          if (msg) { msg.textContent = err.message || 'Please try again.'; msg.classList.add('is-err'); }
        } finally {
          if (btn) btn.disabled = false;
        }
      };
      offersForm.addEventListener('submit', onSubmit);
      STATE.cleanups.push(() => offersForm.removeEventListener('submit', onSubmit));
    }

    if (reduce || lowMem) return;

    // 3. 3D tilt (mouse on desktop, gentle gyroscope on phones) + glass shine + scroll parallax for floating ingredients
    const hero = $('#hero');
    const centerpiece = $('#lux-centerpiece');
    const glassCard = $('#lux-glass-card');

    let targetRx = 0; let targetRy = 0;
    let curRx = 0; let curRy = 0;
    let targetGx = 50; let targetGy = 50;
    let heroVisible = true;

    if (hero && 'IntersectionObserver' in window) {
      const hio = new IntersectionObserver((entries) => { heroVisible = entries[0] ? entries[0].isIntersecting : true; }, { threshold: 0 });
      hio.observe(hero);
      STATE.cleanups.push(() => hio.disconnect());
    }

    if (desktopFine && hero) {
      const onMove = (e) => {
        const r = hero.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
        targetRy = Math.max(-9, Math.min(9, nx * 8.5));
        targetRx = Math.max(-7, Math.min(7, -ny * 6.5));
        if (glassCard) {
          const gr = glassCard.getBoundingClientRect();
          targetGx = ((e.clientX - gr.left) / Math.max(1, gr.width)) * 100;
          targetGy = ((e.clientY - gr.top) / Math.max(1, gr.height)) * 100;
          glassCard.style.setProperty('--gx', `${targetGx.toFixed(1)}%`);
          glassCard.style.setProperty('--gy', `${targetGy.toFixed(1)}%`);
        }
      };
      const onLeave = () => { targetRx = 0; targetRy = 0; };
      hero.addEventListener('pointermove', onMove, { passive: true });
      hero.addEventListener('pointerleave', onLeave, { passive: true });
      STATE.cleanups.push(() => {
        hero.removeEventListener('pointermove', onMove);
        hero.removeEventListener('pointerleave', onLeave);
      });
    } else if (mobile && window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
      // Passive gyroscope tilt on Android / browsers that expose deviceorientation without modal prompt.
      const onOrient = (e) => {
        if (e.gamma == null || e.beta == null) return;
        targetRy = Math.max(-6, Math.min(6, (e.gamma / 45) * 6));
        targetRx = Math.max(-5, Math.min(5, ((e.beta - 45) / 45) * 5));
      };
      window.addEventListener('deviceorientation', onOrient, { passive: true });
      STATE.cleanups.push(() => window.removeEventListener('deviceorientation', onOrient));
    }

    let lastScroll = -1;
    let dirtyTilt = true;
    const parallaxScale = mobile ? 0.55 : 1;

    const tick = () => {
      STATE.raf = requestAnimationFrame(tick);
      if (!heroVisible) return;

      curRx += (targetRx - curRx) * 0.08;
      curRy += (targetRy - curRy) * 0.08;
      const movedTilt = Math.abs(targetRx - curRx) > 0.02 || Math.abs(targetRy - curRy) > 0.02;
      if ((movedTilt || dirtyTilt) && centerpiece) {
        dirtyTilt = false;
        centerpiece.style.setProperty('--rx', `${curRx.toFixed(2)}deg`);
        centerpiece.style.setProperty('--ry', `${curRy.toFixed(2)}deg`);
        const floats = $$('#lux-floats .lux-float');
        for (const fl of floats) {
          const d = Number(fl.dataset.depth) || 0.2;
          fl.style.setProperty('--px', `${(curRy * d * 4.5).toFixed(1)}px`);
          fl.style.setProperty('--py-tilt', `${(-curRx * d * 3.5).toFixed(1)}px`);
        }
      }

      const sy = window.scrollY;
      if (sy !== lastScroll) {
        lastScroll = sy;
        const clamped = Math.min(sy, 900);
        const floats = $$('#lux-floats .lux-float');
        for (const fl of floats) {
          const d = Number(fl.dataset.depth) || 0.2;
          fl.style.setProperty('--py', `${(clamped * d * parallaxScale).toFixed(1)}px`);
        }
        if (hero) hero.style.setProperty('--hero-scroll', `${(clamped * 0.14 * parallaxScale).toFixed(1)}px`);
      }
    };
    STATE.raf = requestAnimationFrame(tick);
  }

  function stepHero(d) { swapHeroItem(STATE.heroIdx + (Number(d) || 1), Number(d) || 1); }
  function pickShelf(i) { swapShelfItem(Number(i) || 0); }

  window.PMLuxury = { renderHome, renderFooter, mount, unmount, stepHero, pickShelf };
})();
