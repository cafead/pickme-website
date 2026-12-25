/* Pick Me Cafe menu, "colour cards" (owner, 25 Dec 2026). Fetched by app.js only when this look is on
   (Edit website > Menu > "How items are shown", or ?menu=pop to try it for a visit).
   app.js builds the cards and keeps every price button as it is; this file only chooses each card's colour and big
   word, knows which photos have a ready cut-out (no background), and runs the motion.
   Motion: only with html.anim and never with reduced motion; transform and opacity only; cards off the screen rest. */
(function () {
  'use strict';
  const html = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => !html.classList.contains('anim') || reduced.matches;
  const squash = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

  /* ---- cut-outs ----
     Made off the site with a high-detail model (BiRefNet) and checked by eye at the edges, then saved in
     /img/cutouts as WebP (640 px on the long side). CUTS is file name: [width, height]; see CLAUDE.md for how they are made.
     A card uses a cut-out when the item's name (letters and digits only, lower case) is in NAMES. An item with a
     photo but no cut-out shows its photo in a round frame instead, so nothing is ever missing.
     If an item's photo is replaced in admin, take its name out of NAMES until a new cut-out is made. */
  /* CUTS:start */
  const CUTS = {
    'black-forest': [582, 640], 'blue-lagoon': [513, 640], 'blueberry-cheesecake': [640, 494],
    'blueberry-matcha': [366, 640], 'chocolate-cheesecake': [640, 511], 'chocolate-frappe': [311, 640],
    'coconut-black-coffee': [490, 640], 'coconut-cheesecake': [640, 504], 'coconut-matcha-cold-foam': [478, 640],
    'cookie': [640, 457], 'double-shot-on-ice': [473, 640], 'hot-chocolate': [604, 640],
    'iced-americano': [389, 640], 'iced-cherry-chai': [303, 640], 'muffin': [450, 640],
    'oreo-frappe': [284, 640], 'pina-colada': [340, 632], 'shirley-temple': [267, 640],
    'strawberry-cheesecake': [640, 547], 'strawberry-matcha': [335, 640], 'virgin-margarita': [623, 640],
    'white-forest': [515, 640],
    /* the items that used to sit in a gold ring (owner, 25 Dec 2026: "isolate it and keep it like this black forest") */
    'americano': [424, 350], 'black-tea': [640, 316], 'blueberry-milkshake': [320, 640],
    'brownie': [545, 640], 'brownie-with-ice-cream': [640, 379], 'butterscotch-cake': [386, 333],
    'cafe-latte': [429, 603], 'cappuccino': [460, 406], 'chocolate-milkshake': [319, 640],
    'cinderella': [634, 551], 'coconut-cream-cake': [640, 455], 'dark-chocolate-truffle-cake': [640, 593],
    'doppio': [587, 527], 'egg-ramen': [638, 640], 'espresso': [640, 493],
    'green-tea': [551, 640], 'hot-dog': [640, 606], 'hot-lemon-honey': [576, 640],
    'hot-milk': [219, 415], 'ice-21st-love': [586, 577], 'ice-blueberry': [561, 640],
    'ice-butter-bar': [535, 376], 'ice-butterscotch': [561, 640], 'ice-caramel': [561, 640],
    'ice-cherry': [561, 640], 'ice-choco-bar': [271, 640], 'ice-chocolate': [561, 640],
    'ice-chocolate-chip': [561, 640], 'ice-coconut': [561, 640], 'ice-cookies-and-cream': [561, 640],
    'ice-cup': [561, 640], 'ice-imported': [640, 197], 'ice-oreo': [280, 640],
    'ice-strawberry': [561, 640], 'ice-vanilla': [561, 640], 'iced-cappuccino': [354, 640],
    'iced-latte': [279, 514], 'iced-mocha': [341, 640], 'jasmine-tea': [246, 507],
    'long-black': [640, 635], 'masala-tea': [390, 477], 'matcha-latte': [489, 640],
    'mix-ramen': [607, 640], 'original-cheesecake': [513, 470], 'plain-ramen': [640, 558],
    'red-velvet-cake': [530, 467], 'regular-tea': [639, 594], 'sandwich-chicken': [620, 516],
    'sandwich-veg': [634, 377], 'sausage-ramen': [640, 481], 'strawberry-milkshake': [416, 623],
    'virgin-bellini': [422, 568], 'virgin-daiquiri': [361, 586], 'virgin-mojito': [274, 565],
    'water': [248, 640],
  };
  const NAMES = {
    blackforest: 'black-forest', blackforestcake: 'black-forest', blueberrycheesecake: 'blueberry-cheesecake',
    blueberrymatcha: 'blueberry-matcha', blueberrymatchalatte: 'blueberry-matcha', bluelagoon: 'blue-lagoon',
    cherrychailatte: 'iced-cherry-chai', chocolatecheesecake: 'chocolate-cheesecake', chocolatefrappe: 'chocolate-frappe',
    coconutblackcoffee: 'coconut-black-coffee', coconutcheesecake: 'coconut-cheesecake', coconutmatchacoldfoam: 'coconut-matcha-cold-foam',
    coconutmatchacoldfoamlatte: 'coconut-matcha-cold-foam', coconutsnowwhitecheesecake: 'coconut-cheesecake', cookie: 'cookie',
    cookies: 'cookie', cupcake: 'muffin', doubleshotonice: 'double-shot-on-ice',
    hotchocolate: 'hot-chocolate', icedamericano: 'iced-americano', icedcherrychai: 'iced-cherry-chai',
    icedcherrychailatte: 'iced-cherry-chai', margarita: 'virgin-margarita', muffin: 'muffin',
    muffincupcake: 'muffin', oreofrappe: 'oreo-frappe', pickmedoubleshotonice: 'double-shot-on-ice',
    pinacolada: 'pina-colada', shirleytemple: 'shirley-temple', strawberrycheesecake: 'strawberry-cheesecake',
    strawberrymatcha: 'strawberry-matcha', strawberrymatchalatte: 'strawberry-matcha', virginmargarita: 'virgin-margarita',
    virginpinacolada: 'pina-colada', whiteforest: 'white-forest', whiteforestcake: 'white-forest',
    '21stlove': 'ice-21st-love', americano: 'americano', blacktea: 'black-tea',
    blueberry: 'ice-blueberry', blueberrymilkshake: 'blueberry-milkshake', brownie: 'brownie',
    browniewithicecream: 'brownie-with-ice-cream', butterbar: 'ice-butter-bar', butterscotch: 'ice-butterscotch',
    butterscotchcake: 'butterscotch-cake', cafelatte: 'cafe-latte', cappuccino: 'cappuccino',
    caramel: 'ice-caramel', cherry: 'ice-cherry', chocobar: 'ice-choco-bar',
    chocolate: 'ice-chocolate', chocolatechip: 'ice-chocolate-chip', chocolatemilkshake: 'chocolate-milkshake',
    cinderella: 'cinderella', coconut: 'ice-coconut', coconutcreamcake: 'coconut-cream-cake',
    cookiesandcream: 'ice-cookies-and-cream', cupicecream: 'ice-cup', darkchocolatetrufflecake: 'dark-chocolate-truffle-cake',
    doppio: 'doppio', eggramen: 'egg-ramen', espresso: 'espresso',
    greentea: 'green-tea', hotdogchicken: 'hot-dog', hotlemonhoney: 'hot-lemon-honey',
    hotmilk: 'hot-milk', icedcappuccino: 'iced-cappuccino', icedlatte: 'iced-latte',
    icedmocha: 'iced-mocha', importedicecreamofchoice: 'ice-imported', jasminetea: 'jasmine-tea',
    longblack: 'long-black', masalatea: 'masala-tea', matchalatte: 'matcha-latte',
    mixramen: 'mix-ramen', oreo: 'ice-oreo', originalcheesecake: 'original-cheesecake',
    plainramen: 'plain-ramen', redvelvetcake: 'red-velvet-cake', regulartea: 'regular-tea',
    sandwichchicken: 'sandwich-chicken', sandwichveg: 'sandwich-veg', sausageramen: 'sausage-ramen',
    strawberry: 'ice-strawberry', strawberrymilkshake: 'strawberry-milkshake', vanilla: 'ice-vanilla',
    virginbellini: 'virgin-bellini', virgindaiquiri: 'virgin-daiquiri', virginmojito: 'virgin-mojito',
    water: 'water',
  };
  /* These cut-outs were made from the stock photo an item had on 25 Dec 2026. Each one is used only while the item
     still has that photo: once the owner uploads a photo of their own, the new photo shows (in a ring) instead of
     an old cut-out of something else. */
  const STOCK = {
    'americano': '1551030173-122aabc4489c', 'black-tea': '1594631252845-29fc4cc8cde9',
    'blueberry-milkshake': '1553177595-4de2bb0842b9', 'brownie': '1610143560214-73f246c30093',
    'brownie-with-ice-cream': '1624353365286-3f8d62daad51', 'butterscotch-cake': '1571115177098-24ec42ed204d',
    'cafe-latte': '1570968915860-54d5c301fa9f', 'cappuccino': '1534778101976-62847782c213',
    'chocolate-milkshake': '1786052598262-9c649b0d825f', 'cinderella': '1536935338788-846bb9981813',
    'coconut-cream-cake': '1588195538326-c5b1e9f80a1b', 'dark-chocolate-truffle-cake': '1606890737304-57a1ca8a5b62',
    'doppio': '1514432324607-a09d9b4aefdd', 'egg-ramen': '1612927601601-6638404737ce',
    'espresso': '1510591509098-f4fdc6d0ff04', 'green-tea': '1627435601361-ec25f5b1d0e5',
    'hot-dog': '1619740455993-9e612b1af08a', 'hot-lemon-honey': '1637216789852-d2c6d5de6f68',
    'hot-milk': '1550583724-b2692b85b150', 'ice-21st-love': '1543255006-d6395b6f1171',
    'ice-blueberry': '1747292718367-099a45c56eac', 'ice-butter-bar': '1561588012-17a0e1119c0e',
    'ice-butterscotch': '1626182767767-ca6edbb7a6c7', 'ice-caramel': '1570835226811-0ecd174631f7',
    'ice-cherry': '1600796151015-fade25ec92b1', 'ice-choco-bar': '1594305178909-03ab72b8205e',
    'ice-chocolate': '1563805042-7684c019e1cb', 'ice-chocolate-chip': '1610643871298-7a097d44b65e',
    'ice-coconut': '1627373717559-17b8b84b2c84', 'ice-cookies-and-cream': '1686948927872-af1042ff16dc',
    'ice-cup': '1621693129587-48dd0d0aa740', 'ice-imported': '1629385744299-74b9cf013f52',
    'ice-oreo': '1642646669923-074199898e3c', 'ice-strawberry': '1497034825429-c343d7c6a68f',
    'ice-vanilla': '1560008581-09826d1de69e', 'iced-cappuccino': '1572490122747-3968b75cc699',
    'iced-latte': '1461023058943-07fcbe16d735', 'iced-mocha': '1578314675249-a6910f80cc4e',
    'jasmine-tea': '1641997827504-268ad940f1e3', 'long-black': '1497935586351-b67a49e012bf',
    'masala-tea': '1761483281417-778013dc0177', 'mix-ramen': '1569718212165-3a8278d5f624',
    'original-cheesecake': '1524351199678-941a58a3df50', 'plain-ramen': '1664337873053-840ea51d271d',
    'red-velvet-cake': '1586788680434-30d324b2d46f', 'regular-tea': '1561336313-0bd5e0b27ec8',
    'sandwich-chicken': '1528735602780-2552fd46c7af', 'sandwich-veg': '1655279562015-047c3da9a271',
    'sausage-ramen': '1638866281450-3933540af86a', 'strawberry-milkshake': '1579954115545-a95591f28bfc',
    'virgin-bellini': '1563223771-5fe4038fbfc9', 'virgin-daiquiri': '1560512823-829485b8bf24',
    'virgin-mojito': '1513558161293-cdaf765ed2fd', 'water': '1548839140-29a749e1cf4d',
  };
  /* CUTS:end */
  function cut(it) {
    if (!it || !it.image) return null;
    const f = NAMES[squash(it.name)];
    const d = f && CUTS[f];
    if (d && STOCK[f] && !String(it.image).includes(STOCK[f])) return null;
    return d ? { src: `/img/cutouts/${f}.webp?v=${window.PM_V || ''}`, w: d[0], h: d[1] } : null;
  }

  /* ---- colours ----
     Deep, rich tones so the cream words pass contrast (4.5:1 or better on the base colour). A flavour picks its own
     colour by name; everything else takes the next colour in the round, never the same as the card before. */
  const TONE = {
    espresso: ['#5E3A1C', '#99642F'],
    berry: ['#9E1C35', '#D2435C'],
    forest: ['#1D5C3A', '#37945D'],
    gold: ['#8E5C0E', '#C9912F'],
    indigo: ['#2D3990', '#5668D8'],
    terra: ['#A04427', '#D47149'],
    teal: ['#15656A', '#2C9CA1'],
    plum: ['#5A296E', '#8C48A8'],
    cocoa: ['#3A2017', '#6C3C28'],
    lagoon: ['#0E5C99', '#2E95D8'],
    night: ['#25252B', '#4C4C58'],
  };
  const ROUND = ['espresso', 'berry', 'forest', 'gold', 'indigo', 'terra', 'teal', 'plum', 'cocoa'];
  const FLAVOUR = [
    [/strawberr|cherry|shirley|velvet|cranberr|raspberr|black forest/, 'berry'],
    [/blue ?lagoon/, 'lagoon'],
    [/blueberr/, 'indigo'],
    [/matcha|green|mojito|margarita|lime|mint|apple/, 'forest'],
    [/oreo|cookies? and cream/, 'night'],
    [/chocolate|choco|mocha|brownie|truffle|black forest|cookie/, 'cocoa'],
    [/coconut|snow|white forest|colada|vanilla/, 'teal'],
    [/caramel|butterscotch|honey|lemon|mango|bellini|butter/, 'gold'],
    [/chai|masala|cinnamon|ramen/, 'terra'],
    [/daiquiri|cinderella|grape|jasmine/, 'plum'],
  ];
  function look(it, n, prev) {
    const name = String((it && it.name) || '').toLowerCase();
    let key = (FLAVOUR.find(([re]) => re.test(name)) || [])[1];
    if (!key) {
      key = ROUND[n % ROUND.length];
      if (key === prev) key = ROUND[(n + 1) % ROUND.length];
    }
    return { key, pc: TONE[key][0], pc2: TONE[key][1] };
  }

  /* ---- the big word behind: the most telling word of the name ---- */
  const SMALL = new Set(['pick', 'me', 'on', 'of', 'the', 'and', 'with', 'in', 'cake', 'cheese', 'iced', 'ice', 'hot', 'virgin', 'cup', 'cream', 'choice', 'imported']);
  function word(name) {
    const all = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean);
    const good = all.filter((w) => !SMALL.has(w.toLowerCase()) && w.length > 2);
    const from = good.length ? good : all;
    return from.reduce((a, b) => (b.length > a.length ? b : a), '').toUpperCase();
  }

  /* ---- motion ---- */
  let io = null;
  let safety = 0;
  function mount(root) {
    if (io) { io.disconnect(); io = null; }
    clearTimeout(safety);
    drop();
    const grid = root && root.querySelector('.menu-pop');
    if (!grid || calm() || !('IntersectionObserver' in window)) return;
    const cards = Array.from(grid.querySelectorAll('.mp'));
    if (!cards.length) return;
    const arrive = (el, k) => {
      if (el.classList.contains('in')) return;
      el.style.setProperty('--i', k);
      el.classList.add('in');
      setTimeout(() => el.classList.add('is-set'), 1250 + k * 60);
    };
    try {
      grid.classList.add('is-live');
      io = new IntersectionObserver((entries) => {
        let k = 0;
        entries.forEach((e) => {
          if (e.isIntersecting) { arrive(e.target, Math.min(k++, 8)); e.target.classList.add('on'); }
          else { e.target.classList.remove('on'); if (e.boundingClientRect.bottom < 0) arrive(e.target, 0); } // already scrolled past: just show it
        });
      }, { rootMargin: '0px 0px -4% 0px', threshold: 0.04 });
      cards.forEach((c) => io.observe(c));
      // never leave a card unseen: anything on the screen that has not arrived after a moment is simply shown
      safety = setTimeout(() => {
        const h = window.innerHeight;
        cards.forEach((c) => { const r = c.getBoundingClientRect(); if (r.top < h && r.bottom > 0) arrive(c, 0); });
      }, 900);
    } catch (e) {
      grid.classList.remove('is-live');
    }
  }

  // Pointer tilt (mouse only): the card leans a little toward the pointer; the photo and word shift against each other.
  let cur = null, raf = 0;
  const aim = { x: 0, y: 0 }, at = { x: 0, y: 0 };
  function drop() {
    if (!cur) return;
    const c = cur; cur = null;
    cancelAnimationFrame(raf); raf = 0;
    c.classList.remove('is-tilt');
    ['--rx', '--ry', '--mx', '--my'].forEach((p) => c.style.removeProperty(p));
    at.x = at.y = aim.x = aim.y = 0;
  }
  function tick() {
    raf = 0;
    if (!cur) return;
    at.x += (aim.x - at.x) * 0.14; at.y += (aim.y - at.y) * 0.14;
    cur.style.setProperty('--ry', (at.x * 5.5).toFixed(2) + 'deg');
    cur.style.setProperty('--rx', (at.y * -4.5).toFixed(2) + 'deg');
    cur.style.setProperty('--mx', at.x.toFixed(3));
    cur.style.setProperty('--my', at.y.toFixed(3));
    if (Math.abs(aim.x - at.x) + Math.abs(aim.y - at.y) > 0.002) raf = requestAnimationFrame(tick);
  }
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const c = e.target && e.target.closest ? e.target.closest('.menu-pop.is-live .mp.is-set') : null;
    if (c !== cur) { drop(); if (c && !calm()) { cur = c; c.classList.add('is-tilt'); } }
    if (!cur) return;
    const r = cur.getBoundingClientRect();
    aim.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    aim.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  document.addEventListener('pointerleave', drop);
  window.addEventListener('blur', drop);

  // Added to the order: the photo hops, and a copy of it flies into the order button. Only a look; app.js has
  // already added the item by the time this runs.
  function added(btn) {
    const card = btn && btn.closest ? btn.closest('.mp') : null;
    if (!card || calm()) return;
    card.classList.remove('is-added'); void card.offsetWidth; card.classList.add('is-added');
    setTimeout(() => card.classList.remove('is-added'), 700);
    const img = card.querySelector('.mp-cut, .mp-ring img');
    const goal = ['.dk--order', '.order-pill', '.cart-btn'].map((s) => document.querySelector(s)).find((el) => el && el.getClientRects().length && el.getBoundingClientRect().width > 0);
    if (!img || !goal || !img.animate || !(img.currentSrc || img.src)) return;
    const a = img.getBoundingClientRect(), b = goal.getBoundingClientRect();
    if (!a.width || !a.height) return;
    const fly = document.createElement('div');
    fly.className = 'mp-fly' + (img.classList.contains('mp-cut') ? '' : ' mp-fly--ring');
    fly.style.width = a.width + 'px'; fly.style.height = a.height + 'px';
    const inner = document.createElement('div');
    inner.style.cssText = 'width:100%;height:100%';
    const pic = new Image(); pic.src = img.currentSrc || img.src; pic.alt = '';
    inner.appendChild(pic); fly.appendChild(inner); document.body.appendChild(fly);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const ms = Math.max(520, Math.min(900, 380 + Math.hypot(dx, dy) * 0.55));
    // sideways at a steady pace, up-then-down on its own curve: together they draw an arc
    fly.animate([{ transform: `translate3d(${a.left}px, ${a.top}px, 0)` }, { transform: `translate3d(${a.left + dx}px, ${a.top}px, 0)` }], { duration: ms, easing: 'cubic-bezier(.35, .1, .6, 1)', fill: 'forwards' });
    const done = inner.animate([
      { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate3d(0, ${Math.min(-40, dy * 0.25 - 50)}px, 0) scale(.8) rotate(-8deg)`, opacity: 1, offset: 0.35, easing: 'cubic-bezier(.4, 0, .8, .6)' },
      { transform: `translate3d(0, ${dy}px, 0) scale(.16) rotate(10deg)`, opacity: 0.25 },
    ], { duration: ms, easing: 'cubic-bezier(.2, .6, .4, 1)', fill: 'forwards' });
    const clear = () => fly.remove();
    done.onfinish = clear; done.oncancel = clear;
    setTimeout(clear, ms + 400);
  }

  window.PMPop = { cut, look, word, mount, added };
})();
