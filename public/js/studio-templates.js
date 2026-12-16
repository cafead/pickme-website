/*
 * Design studio, ready-made designs (15 Dec 2026): sizes, photo looks, photo templates, headers, footers and
 * 10-second reel templates. All original Pick Me Cafe designs (ivory and gold, Marcellus / Allura / Jost).
 * "@1", "@2"... are photo slots: the studio fills them with the newest photos and the owner swaps them.
 * window.StudioTemplates = { SIZES, LOOKS, PHOTO, REELS, HEADERS, FOOTERS, TEXTS, defaultKit, INTROS, OUTROS, FRAMES, and the layer makers }
 */
(function () {
  'use strict';
  const T = (text, x, y, w, h, o) => Object.assign({ type: 'text', text, x, y, w, h, font: '@body', size: 40, weight: 400, color: '@ink', align: 'center', lh: 1.2 }, o || {});
  const I = (src, x, y, w, h, o) => Object.assign({ type: 'image', src, x, y, w, h, fit: 'cover', crop: { zoom: 1, x: 0.5, y: 0.5 }, adj: {} }, o || {});
  const R = (x, y, w, h, o) => Object.assign({ type: 'rect', x, y, w, h, fill: '@surface' }, o || {});
  const E = (x, y, w, h, o) => Object.assign({ type: 'ellipse', x, y, w, h, fill: '@gold' }, o || {});
  const L = (x, y, w, o) => Object.assign({ type: 'line', x, y: y - 10, w, h: 20, stroke: '@gold', strokeW: 3 }, o || {});
  const Ic = (name, x, y, s, o) => Object.assign({ type: 'icon', name, x, y, w: s, h: s, color: '@accent' }, o || {});
  const Lg = (x, y, w, h, o) => Object.assign({ type: 'logo', variant: 'mark', x, y, w, h, color: '@gold' }, o || {});
  const G = (x, y, w, h, o) => Object.assign({ type: 'glass', x, y, w, h, radius: Math.round(h / 2), bend: 50, frost: 50, tint: '#FBF6EE' }, o || {});
  const Q = (text, x, y, s, o) => Object.assign({ type: 'qr', text, x, y, w: s, h: s, dark: '@ink', light: '#ffffff' }, o || {});

  const SIZES = [
    { id: 'post45', name: 'Instagram post 4:5', w: 1080, h: 1350 },
    { id: 'square', name: 'Square post 1:1', w: 1080, h: 1080 },
    { id: 'story', name: 'Story or reel 9:16', w: 1080, h: 1920 },
    { id: 'wide', name: 'Wide 16:9 (website, YouTube)', w: 1920, h: 1080 },
    { id: 'fbcover', name: 'Facebook cover', w: 1640, h: 624 },
    { id: 'a5', name: 'Flyer A5 (print)', w: 1748, h: 2480 },
    { id: 'a4', name: 'Poster A4 (print)', w: 2480, h: 3508 },
    { id: 'story4k', name: 'Story 9:16 in 4K', w: 2160, h: 3840 },
  ];

  // Ready-made photo looks (the sliders, all from -100 to 100; blur 0 to 20).
  const LOOKS = [
    { id: 'natural', name: 'Natural', adj: {} },
    { id: 'bright', name: 'Bright and airy', adj: { exposure: 12, shadows: 30, highlights: -15, contrast: -5, vibrance: 12, warmth: 4, clarity: 8 } },
    { id: 'warmcafe', name: 'Warm cafe', adj: { exposure: 6, warmth: 22, tint: 4, contrast: 8, shadows: 15, vibrance: 10, vignette: 18 } },
    { id: 'golden', name: 'Golden hour', adj: { exposure: 4, warmth: 38, tint: 8, highlights: -20, shadows: 18, saturation: 8, vignette: 22, fade: 6 } },
    { id: 'cinema', name: 'Cinematic', adj: { contrast: 18, highlights: -25, shadows: 10, saturation: -8, warmth: 10, fade: 10, vignette: 30, clarity: 15, grain: 8 } },
    { id: 'hdr', name: 'Crisp HDR look', adj: { clarity: 45, shadows: 40, highlights: -40, vibrance: 22, sharpen: 30, contrast: 6 } },
    { id: 'xmas', name: 'Christmas glow', adj: { exposure: 6, warmth: 25, saturation: 18, vibrance: 15, contrast: 10, vignette: 25, shadows: 12 } },
    { id: 'dessert', name: 'Dessert pop', adj: { exposure: 10, vibrance: 30, saturation: 10, clarity: 12, sharpen: 25, highlights: -12, tint: 6 } },
    { id: 'moody', name: 'Moody', adj: { exposure: -10, contrast: 22, saturation: -15, highlights: -30, warmth: 8, vignette: 40, clarity: 10 } },
    { id: 'vintage', name: 'Vintage', adj: { fade: 30, warmth: 20, saturation: -22, contrast: -6, grain: 18, vignette: 20, tint: 6 } },
    { id: 'mono', name: 'Black and white', adj: { saturation: -100, contrast: 20, clarity: 18, vignette: 15 } },
    { id: 'soft', name: 'Soft and dreamy', adj: { exposure: 10, contrast: -18, fade: 18, blur: 0, highlights: -10, warmth: 10, vibrance: 6 } },
  ];

  // Text styles for the Text tab.
  const TEXTS = [
    { name: 'Big heading', l: T('Your heading', 90, 0, 900, 120, { font: '@display', size: 96 }) },
    { name: 'Script line', l: T('Merry Christmas', 90, 0, 900, 140, { font: '@script', size: 120, color: '@accent' }) },
    { name: 'Small capitals', l: T('PICK ME CAFE · HETAUDA', 90, 0, 900, 50, { size: 30, weight: 500, ls: 22, upper: true, color: '@muted' }) },
    { name: 'Body text', l: T('Write something about it here.', 140, 0, 800, 100, { size: 38, color: '@muted', lh: 1.4 }) },
    { name: 'Italic quote', l: T('“The cosiest corner in Hetauda.”', 120, 0, 840, 120, { font: '@serif', italic: true, size: 64 }) },
    { name: 'Price tag', l: T('Rs. 450', 400, 0, 280, 90, { size: 44, weight: 600, color: '#FFFFFF', bg: '@accent', radius: 45, pad: 18, valign: 'middle' }) },
    { name: 'Button', l: T('Order now', 340, 0, 400, 100, { size: 40, weight: 500, color: '@light', bg: '@ink', radius: 50, pad: 22, ls: 6, upper: true, valign: 'middle' }) },
    { name: 'Gold outline', l: T('NEW', 440, 0, 200, 80, { size: 34, weight: 600, color: '@gold', stroke: '@gold', strokeW: 0, bg: null, ls: 30, upper: true, pad: 14 }) },
  ];

  function defaultKit(links) {
    links = links || {};
    const handle = (url, fb) => { const m = /(?:instagram\.com|tiktok\.com)\/(@?[A-Za-z0-9._]+)/.exec(url || ''); return m ? (m[1][0] === '@' ? m[1] : '@' + m[1]) : fb; };
    return {
      theme: 'ivory',
      handles: {
        website: 'pickmecafe.com.np', phone: '9768578666',
        instagram: handle(links.instagram, '@pickme.cafe2026'), tiktok: handle(links.tiktok, '@pickme7461'), facebook: 'Pick Me Cafe', name: 'Pick Me Cafe',
        address: 'Sigreni, Hetauda-12', hours: '7 AM to 8 PM every day',
      },
      links: {
        website: links.website || 'https://pickmecafe.com.np', menu: links.menu || 'https://pickmecafe.com.np/menu', app: links.app || 'https://pickmecafe.com.np/app',
        instagram: links.instagram || 'https://www.instagram.com/pickme.cafe2026', tiktok: links.tiktok || 'https://www.tiktok.com/@pickme7461',
        facebook: links.facebook || '', whatsapp: links.whatsapp || 'https://wa.me/9779768578666', maps: 'https://maps.app.goo.gl/FLCbKPk2KrxUKMND6',
      },
      qr: 'website',
      header: 'classic', footer: 'qrsocial',
      drive: { folder: 'Pick Me Cafe Studio' },
    };
  }

  /* ---------- headers: (width, kit) -> layers at the top ---------- */
  const HEADERS = [
    { id: 'classic', name: 'Centred logo', make: (W) => [
      Lg(W / 2 - 55, 46, 110, 114),
      T('PICK ME CAFE', 0, 172, W, 50, { font: '@display', size: 40, ls: 28, upper: true }),
      L(W / 2 - 110, 236, 220, { strokeW: 2, ends: 'diamond' }),
    ] },
    { id: 'band', name: 'Logo band', make: (W) => [
      R(0, 0, W, 150, { fill: '@surface' }),
      L(0, 150, W, { strokeW: 2, h: 4 }),
      Lg(48, 26, 92, 96),
      T('Pick Me Cafe', 160, 34, 600, 60, { font: '@display', size: 50, align: 'left' }),
      T('COFFEE · CAKES · ICE CREAM', 162, 94, 700, 40, { size: 22, weight: 500, ls: 24, align: 'left', color: '@muted' }),
    ] },
    { id: 'script', name: 'Script name', make: (W) => [
      T('Pick Me', 0, 30, W, 140, { font: '@script', size: 130, color: '@accent' }),
      T('CAFE · HETAUDA', 0, 162, W, 40, { size: 26, weight: 500, ls: 40, upper: true, color: '@muted' }),
    ] },
    { id: 'rule', name: 'Name between lines', make: (W) => [
      L(60, 80, W / 2 - 260, { strokeW: 2 }),
      T('PICK ME CAFE', W / 2 - 200, 54, 400, 54, { font: '@display', size: 40, ls: 20 }),
      L(W / 2 + 200, 80, W / 2 - 260, { strokeW: 2 }),
    ] },
    { id: 'badge', name: 'Round badge', make: (W) => [
      E(44, 40, 150, 150, { fill: '@ink' }),
      Lg(74, 66, 90, 96, { color: '@gold' }),
      T('Pick Me Cafe', 214, 70, 600, 56, { font: '@display', size: 46, align: 'left' }),
      T('Sigreni, Hetauda-12', 216, 128, 600, 40, { size: 26, align: 'left', color: '@muted' }),
    ] },
    { id: 'festive', name: 'Christmas band', make: (W) => [
      R(0, 0, W, 130, { fill: '@red', grad: { c2: '#7E1A20', angle: 90 } }),
      L(0, 132, W, { stroke: '@gold', strokeW: 4 }),
      Ic('snowflake', 40, 33, 64, { color: '#FFFFFF', opacity: 0.85 }),
      Ic('snowflake', W - 104, 33, 64, { color: '#FFFFFF', opacity: 0.85 }),
      T('Merry Christmas from Pick Me Cafe', 120, 34, W - 240, 70, { font: '@display', size: 44, color: '#FFF4DE' }),
    ] },
  ];

  /* ---------- footers: (width, height, kit) -> layers at the bottom; links are clickable in PDFs ---------- */
  const qrLink = (kit) => (kit.links && kit.links[kit.qr || 'website']) || 'https://pickmecafe.com.np';
  const FOOTERS = [
    { id: 'qrsocial', name: 'QR code and socials', make: (W, H, kit) => [
      R(0, H - 250, W, 250, { fill: '@surface' }),
      L(0, H - 250, W, { strokeW: 2 }),
      Q(qrLink(kit), 50, H - 215, 180, { link: qrLink(kit) }),
      T('Scan to order', 46, H - 34, 190, 30, { size: 22, weight: 500, color: '@muted' }),
      Ic('instagram', 280, H - 210, 46, { link: kit.links.instagram }),
      T('{instagram}', 340, H - 210, 560, 46, { size: 34, align: 'left', valign: 'middle', link: kit.links.instagram }),
      Ic('tiktok', 280, H - 150, 46, { link: kit.links.tiktok }),
      T('{tiktok}', 340, H - 150, 560, 46, { size: 34, align: 'left', valign: 'middle', link: kit.links.tiktok }),
      Ic('web', 280, H - 90, 46, { link: kit.links.website }),
      T('{website}', 340, H - 90, 560, 46, { size: 34, align: 'left', valign: 'middle', link: kit.links.website }),
    ] },
    { id: 'strip', name: 'Social strip', make: (W, H, kit) => {
      const items = [['instagram', '{instagram}', kit.links.instagram], ['tiktok', '{tiktok}', kit.links.tiktok], ['web', '{website}', kit.links.website]];
      const cw = W / 3;
      return [R(0, H - 120, W, 120, { fill: '@ink' })].concat(...items.map(([ic, txt, link], i) => [
        Ic(ic, i * cw + 30, H - 84, 48, { color: '@gold', link }),
        T(txt, i * cw + 86, H - 84, cw - 96, 48, { size: Math.round(W / 40), align: 'left', valign: 'middle', color: '@light', link }),
      ]));
    } },
    { id: 'orderbar', name: 'Order online bar', make: (W, H, kit) => [
      R(0, H - 170, W, 170, { fill: '@accent', grad: { c2: '@gold', angle: 90 } }),
      T('Order at {website}', 50, H - 140, W - 300, 60, { font: '@display', size: 50, align: 'left', color: '#FFFFFF', link: kit.links.menu }),
      T('{phone} · {address}', 52, H - 72, W - 300, 40, { size: 28, align: 'left', color: '#FFF7E8' }),
      Q(qrLink(kit), W - 190, H - 155, 140, { light: '#FFFFFF', link: qrLink(kit) }),
    ] },
    { id: 'minimal', name: 'One line', make: (W, H, kit) => [
      L(W * 0.2, H - 110, W * 0.6, { strokeW: 2 }),
      T('{website}  ·  {instagram}  ·  {phone}', 40, H - 86, W - 80, 50, { size: Math.round(W / 36), color: '@muted', link: kit.links.website }),
    ] },
    { id: 'apps', name: 'Get the app', make: (W, H, kit) => [
      R(40, H - 230, W - 80, 190, { fill: '@ink', radius: 32 }),
      Q(kit.links.app, 70, H - 205, 140, { light: '#FFFFFF', link: kit.links.app }),
      T('Get the Pick Me Cafe app', 240, H - 196, W - 320, 56, { font: '@display', size: 44, align: 'left', color: '@light', link: kit.links.app }),
      T('Order, collect points, spin Santa’s wheel', 240, H - 132, W - 320, 44, { size: 30, align: 'left', color: '@gold' }),
    ] },
  ];

  /* ---------- photo templates ---------- */
  const PHOTO = [
    { id: 'glass-post', name: 'Liquid glass', cat: 'Glass', size: 'square', theme: 'ivory', layers: () => [
      I('@1', 0, 0, 1080, 1080, { adj: { exposure: 4, vibrance: 10, warmth: 6 } }),
      G(151, 222, 778, 248, { radius: 124, gid: 'glass' }),
      T('Christmas Week', 151, 246, 778, 150, { font: '@script', size: 118, color: '#3B2A1A', gid: 'glass' }),
      T('Pick Me Cafe · Hetauda', 151, 384, 778, 40, { size: 24, weight: 500, ls: 30, upper: true, color: '#785822', gid: 'glass' }),
      Lg(49, 43, 130, 135, { color: '@gold' }),
    ] },
    { id: 'glass-story', name: 'Liquid glass (story 9:16)', cat: 'Glass', size: 'story', theme: 'ivory', layers: () => [
      I('@1', 0, 0, 1080, 1920, { adj: { exposure: 4, vibrance: 10, warmth: 6 } }),
      G(110, 560, 860, 300, { radius: 150, gid: 'glass' }),
      T('Christmas Week', 110, 588, 860, 180, { font: '@script', size: 140, color: '#3B2A1A', gid: 'glass' }),
      T('Pick Me Cafe · Hetauda', 110, 760, 860, 46, { size: 28, weight: 500, ls: 30, upper: true, color: '#785822', gid: 'glass' }),
      Lg(60, 70, 150, 156, { color: '@gold' }),
      G(190, 1640, 700, 120, { radius: 60, bend: 40, gid: 'glass2' }),
      T('{website}', 190, 1676, 700, 50, { size: 34, weight: 500, ls: 8, color: '#3B2A1A', gid: 'glass2' }),
    ] },
    { id: 'xmas-feast', name: 'Christmas feast', cat: 'Christmas', size: 'post45', theme: 'christmas', fx: 'snow', layers: (k) => [
      I('@1', 0, 0, 1080, 1350, { adj: { exposure: 4, warmth: 20, vibrance: 14, vignette: 20 }, overlay: { c: 'rgba(36,18,15,0)', c2: 'rgba(36,18,15,0.85)', angle: 180, a: 1 } }),
      T('Merry', 0, 830, 1080, 150, { font: '@script', size: 150, color: '#F3D98B' }),
      T('CHRISTMAS', 0, 965, 1080, 110, { font: '@display', size: 104, ls: 18, color: '#FFF6E6' }),
      L(380, 1100, 320, { stroke: '#E2C27A', strokeW: 2, ends: 'diamond' }),
      T('Cakes, hot chocolate and warm corners at Pick Me Cafe', 160, 1130, 760, 90, { size: 34, color: '#F6E9D3', lh: 1.35 }),
      T('{website}', 0, 1262, 1080, 44, { size: 28, ls: 12, color: '#E2C27A', link: k.links.website }),
    ] },
    { id: 'cake-week', name: 'Cake of the week', cat: 'Cakes', size: 'square', theme: 'blush', layers: () => [
      E(250, 150, 580, 580, { fill: null, stroke: '@gold', strokeW: 6 }),
      I('@1', 270, 170, 540, 540, { mask: 'circle', adj: { exposure: 8, vibrance: 20, clarity: 10 } }),
      T('CAKE OF THE WEEK', 0, 64, 1080, 50, { size: 30, weight: 500, ls: 30, color: '@muted' }),
      T('Red Velvet', 0, 760, 1080, 120, { font: '@display', size: 92 }),
      T('Soft layers, cream cheese frosting', 0, 870, 1080, 50, { font: '@serif', italic: true, size: 40, color: '@muted' }),
      T('Rs. 1,450 · 1 Pound', 380, 945, 320, 76, { size: 32, weight: 600, color: '#FFFFFF', bg: '@accent', radius: 38, pad: 16, valign: 'middle' }),
    ] },
    { id: 'menu-spot', name: 'Menu spotlight', cat: 'Menu', size: 'post45', theme: 'ivory', layers: () => [
      I('@1', 60, 60, 960, 900, { radius: 36, adj: { exposure: 6, vibrance: 15, clarity: 12, warmth: 6 } }),
      T('NEW ON THE MENU', 0, 1000, 1080, 44, { size: 28, weight: 500, ls: 30, color: '@accent' }),
      T('Iced Caramel Latte', 60, 1050, 960, 100, { font: '@display', size: 80 }),
      T('Rs. 320', 430, 1170, 220, 74, { size: 34, weight: 600, color: '#FFFFFF', bg: '@ink', radius: 37, pad: 14, valign: 'middle' }),
      Lg(940, 1210, 90, 94),
    ] },
    { id: 'order-story', name: 'Order in 3 taps (story)', cat: 'Ordering', size: 'story', theme: 'ivory', layers: (k) => [
      I('@1', 0, 0, 1080, 980, { adj: { exposure: 6, warmth: 8 } }),
      R(0, 900, 1080, 1020, { fill: '@bg', radius: 60 }),
      T('Order in 3 taps', 0, 960, 1080, 110, { font: '@display', size: 84 }),
      ...[['1', 'Open pickmecafe.com.np'], ['2', 'Pick your favourites'], ['3', 'Pay at the cafe or online']].flatMap(([n, txt], i) => [
        E(150, 1120 + i * 150, 96, 96, { fill: '@gold' }),
        T(n, 150, 1120 + i * 150, 96, 96, { font: '@display', size: 52, color: '#FFFFFF', valign: 'middle' }),
        T(txt, 280, 1120 + i * 150, 700, 96, { size: 42, align: 'left', valign: 'middle' }),
      ]),
      Q(k.links.menu, 400, 1590, 280, { link: k.links.menu }),
      T('Scan to see the menu', 0, 1890 - 50, 1080, 44, { size: 30, color: '@muted' }),
    ] },
    { id: 'event', name: 'Event night', cat: 'Events', size: 'post45', theme: 'noel', fx: 'lights', layers: (k) => [
      I('@1', 0, 0, 1080, 1350, { adj: { exposure: -6, contrast: 10, warmth: 15 }, overlay: { c: 'rgba(15,27,45,0.25)', c2: 'rgba(15,27,45,0.95)', angle: 180, a: 1 } }),
      R(80, 80, 200, 220, { fill: '@gold', radius: 24 }),
      T('DEC', 80, 104, 200, 50, { size: 38, weight: 600, ls: 20, color: '@dark' }),
      T('24', 80, 150, 200, 120, { font: '@display', size: 110, color: '@dark' }),
      T('Christmas Eve', 0, 880, 1080, 120, { font: '@script', size: 130, color: '@gold' }),
      T('LIVE MUSIC · HOT CHOCOLATE · CAKES', 0, 1010, 1080, 50, { size: 30, weight: 500, ls: 18, color: '@ink' }),
      T('From 5 PM at Pick Me Cafe, Sigreni', 0, 1080, 1080, 50, { size: 34, color: '@muted' }),
      T('Book a table', 380, 1170, 320, 84, { size: 34, weight: 500, ls: 6, upper: true, color: '@dark', bg: '@gold', radius: 42, pad: 18, valign: 'middle', link: k.links.website }),
    ] },
    { id: 'hours', name: 'Opening hours', cat: 'Cafe', size: 'square', theme: 'espresso', layers: () => [
      I('@1', 0, 0, 1080, 1080, { adj: { exposure: -15, saturation: -20, blur: 4 }, overlay: { c: 'rgba(43,29,20,0.55)', a: 1 } }),
      Lg(475, 120, 130, 135, { color: '@gold' }),
      T('We are open', 0, 300, 1080, 140, { font: '@script', size: 130, color: '@gold' }),
      T('7 AM – 8 PM', 0, 470, 1080, 130, { font: '@display', size: 120 }),
      T('EVERY DAY', 0, 610, 1080, 50, { size: 34, weight: 500, ls: 40, color: '@muted' }),
      L(390, 720, 300, { ends: 'diamond' }),
      T('Sigreni, Hetauda-12 · {phone}', 0, 780, 1080, 50, { size: 34, color: '@ink' }),
    ] },
    { id: 'guest-love', name: 'Guest review', cat: 'Reviews', size: 'square', theme: 'ivory', layers: () => [
      R(60, 60, 960, 960, { fill: '@surface', radius: 40, shadow: 18 }),
      ...[0, 1, 2, 3, 4].map((i) => Ic('star', 370 + i * 70, 150, 60, { color: '@gold' })),
      T('“Best cheesecake in Hetauda and the coffee is just right. We come every weekend.”', 140, 270, 800, 360, { font: '@serif', italic: true, size: 62, lh: 1.3 }),
      I('@1', 470, 680, 140, 140, { mask: 'circle', stroke: '@gold', strokeW: 5 }),
      T('A happy guest on Google', 0, 850, 1080, 50, { size: 32, weight: 500, color: '@muted' }),
    ] },
    { id: 'newyear', name: 'Happy New Year 2027', cat: 'New Year', size: 'post45', theme: 'newyear', fx: 'confetti', layers: () => [
      R(0, 0, 1080, 1350, { fill: '@bg', grad: { c2: '#1C1A2E', angle: 160 } }),
      T('Happy New Year', 0, 300, 1080, 160, { font: '@script', size: 150, color: '@gold' }),
      T('2027', 0, 450, 1080, 330, { font: '@display', size: 320, grad: { c2: '#9C7A22', angle: 180 }, color: '#F4DC8A' }),
      L(340, 820, 400, { ends: 'diamond' }),
      T('Thank you for a wonderful first year with us', 160, 860, 760, 110, { size: 38, color: '@ink', lh: 1.35 }),
      Lg(490, 1100, 100, 104, { color: '@gold' }),
      T('PICK ME CAFE', 0, 1215, 1080, 44, { size: 28, ls: 30, color: '@muted' }),
    ] },
    { id: 'preorder', name: 'Pre-order cakes (story)', cat: 'Cakes', size: 'story', theme: 'christmas', fx: 'snow', layers: (k) => [
      R(0, 0, 1080, 1920, { fill: '@bg' }),
      T('Christmas cakes', 0, 140, 1080, 150, { font: '@script', size: 150, color: '@red' }),
      T('PRE-ORDER NOW', 0, 300, 1080, 60, { size: 40, weight: 500, ls: 30, color: '@green' }),
      I('@1', 90, 420, 900, 1000, { mask: 'arch', stroke: '@gold', strokeW: 8, adj: { exposure: 8, vibrance: 18, warmth: 10 } }),
      T('Order 4 hours ahead · Pick up or delivery in Hetauda', 120, 1470, 840, 110, { size: 38, color: '@muted', lh: 1.35 }),
      T('Order on the website', 290, 1620, 500, 96, { size: 36, weight: 500, color: '#FFFFFF', bg: '@red', radius: 48, pad: 20, valign: 'middle', link: k.links.website }),
      T('{website}/cake', 0, 1760, 1080, 50, { size: 32, ls: 6, color: '@accent' }),
    ] },
    { id: 'duo', name: 'Two photos', cat: 'Collage', size: 'post45', theme: 'ivory', layers: () => [
      I('@1', 40, 40, 1000, 620, { radius: 28 }),
      I('@2', 40, 690, 490, 620, { radius: 28 }),
      R(560, 690, 480, 620, { fill: '@surface', radius: 28 }),
      T('Little moments', 580, 800, 440, 220, { font: '@script', size: 100, color: '@accent' }),
      T('at Pick Me Cafe', 580, 1030, 440, 60, { font: '@display', size: 44 }),
      Lg(760, 1150, 80, 84),
    ] },
    { id: 'trio', name: 'Three photos', cat: 'Collage', size: 'square', theme: 'minimal', layers: () => [
      I('@1', 0, 0, 660, 1080),
      I('@2', 680, 0, 400, 530),
      I('@3', 680, 550, 400, 530),
      R(40, 900, 560, 140, { fill: 'rgba(255,255,255,0.92)', radius: 20 }),
      T('This week at Pick Me', 60, 935, 520, 70, { font: '@display', size: 50 }),
    ] },
    { id: 'offer', name: 'Offer badge', cat: 'Offers', size: 'square', theme: 'christmas', layers: () => [
      I('@1', 0, 0, 1080, 1080, { adj: { exposure: 5, vibrance: 15 } }),
      E(600, 80, 400, 400, { fill: '@red', shadow: 30 }),
      E(625, 105, 350, 350, { fill: null, stroke: '#F3D98B', strokeW: 4, dash: 10 }),
      T('20%', 600, 160, 400, 150, { font: '@display', size: 140, color: '#FFFFFF' }),
      T('OFF', 600, 310, 400, 70, { size: 56, weight: 600, ls: 30, color: '#F3D98B' }),
      R(0, 880, 1080, 200, { fill: 'rgba(36,18,15,0.82)' }),
      T('All whole cakes this Christmas week', 0, 925, 1080, 60, { font: '@display', size: 48, color: '#FFF4DE' }),
      T('Use the code at the counter or on the website', 0, 995, 1080, 44, { size: 30, color: '#E2C27A' }),
    ] },
    { id: 'cover', name: 'Facebook cover', cat: 'Banners', size: 'fbcover', theme: 'ivory', layers: (k) => [
      I('@1', 820, 0, 820, 624, { adj: { exposure: 6, warmth: 8 } }),
      R(760, 0, 160, 624, { fill: '@bg', grad: { c2: 'rgba(251,246,238,0)', angle: 90 } }),
      Lg(80, 120, 120, 125),
      T('Pick Me Cafe', 230, 130, 600, 90, { font: '@display', size: 74, align: 'left' }),
      T('Coffee · Cakes · Ice cream', 232, 225, 600, 50, { font: '@serif', italic: true, size: 40, align: 'left', color: '@muted' }),
      T('Order at {website}', 82, 380, 600, 70, { size: 32, weight: 500, color: '#FFFFFF', bg: '@accent', radius: 35, pad: 16, valign: 'middle', link: k.links.website }),
    ] },
    { id: 'flyer', name: 'Flyer with footer', cat: 'Print', size: 'a5', theme: 'ivory', layers: (k) => [
      Lg(814, 110, 120, 125),
      T('PICK ME CAFE', 0, 255, 1748, 70, { font: '@display', size: 60, ls: 30 }),
      I('@1', 120, 400, 1508, 1100, { radius: 40, adj: { exposure: 6, clarity: 10 } }),
      T('Your corner in Sigreni', 0, 1560, 1748, 170, { font: '@script', size: 160, color: '@accent' }),
      T('Coffee, fresh cakes, ice cream and a warm place to sit. Open 7 AM to 8 PM every day.', 220, 1750, 1308, 160, { size: 52, color: '@muted', lh: 1.4 }),
      ...FOOTERS[0].make(1748, 2480, k).map((l) => Object.assign(l, { group: 'footer' })),
    ] },
  ];

  /* ---------- 10-second reel templates (1080 x 1920) ---------- */
  const clip = (src, dur, motion, trans) => ({ src, type: 'image', dur, motion, trans, adj: {}, crop: { zoom: 1, x: 0.5, y: 0.5 } });
  const REELS = [
    { id: 'r-glass', name: 'Liquid glass', cat: 'Glass', theme: 'ivory', fx: 'none', fadeOut: true,
      clips: [clip('@1', 5, 'in'), clip('@2', 5, 'out', 'fade')],
      layers: (k) => [
        Lg(60, 70, 150, 156, { color: '@gold', t0: 0.2, anim: 'fade' }),
        G(110, 560, 860, 300, { radius: 150, t0: 0.3, t1: 9.4, anim: 'glide', gid: 'glass' }),
        T('Christmas Week', 110, 588, 860, 180, { font: '@script', size: 140, color: '#3B2A1A', t0: 0.3, t1: 9.4, anim: 'glide', gid: 'glass' }),
        T('Pick Me Cafe · Hetauda', 110, 760, 860, 46, { size: 28, weight: 500, ls: 30, upper: true, color: '#785822', t0: 0.3, t1: 9.4, anim: 'glide', gid: 'glass' }),
        G(190, 1640, 700, 120, { radius: 60, bend: 40, t0: 5.4, anim: 'rise', gid: 'glass2' }),
        T('{website}', 190, 1676, 700, 50, { size: 34, weight: 500, ls: 8, color: '#3B2A1A', t0: 5.4, anim: 'rise', link: k.links.website, gid: 'glass2' }),
      ] },
    { id: 'r-xmas', name: 'Christmas sparkle', cat: 'Christmas', theme: 'christmas', fx: 'snow', fadeOut: true,
      clips: [clip('@1', 2.5, 'in'), clip('@2', 2.5, 'left', 'fade'), clip('@3', 2.5, 'out', 'zoom'), clip('@4', 2.5, 'in', 'fade')],
      layers: (k) => [
        T('Merry', 0, 700, 1080, 170, { font: '@script', size: 170, color: '#F3D98B', shadow: 40, t0: 0.3, t1: 4.6, anim: 'rise' }),
        T('CHRISTMAS', 0, 860, 1080, 120, { font: '@display', size: 110, ls: 16, color: '#FFFFFF', shadow: 40, t0: 0.7, t1: 4.6, anim: 'rise' }),
        T('Cakes · Hot chocolate · Warm corners', 90, 1500, 900, 60, { size: 40, color: '#FFFFFF', shadow: 50, t0: 5, t1: 8, anim: 'fade' }),
        R(0, 1560, 1080, 360, { fill: 'rgba(36,18,15,0.0)', grad: { c2: 'rgba(36,18,15,0.85)', angle: 180 }, t0: 7.6, anim: 'fade' }),
        Lg(470, 1600, 140, 145, { color: '#F3D98B', t0: 7.7, anim: 'pop' }),
        T('{website}', 0, 1770, 1080, 60, { size: 38, ls: 10, color: '#FFFFFF', t0: 8, anim: 'rise', link: k.links.website }),
      ] },
    { id: 'r-menu', name: 'Menu moments', cat: 'Menu', theme: 'ivory', fx: 'none',
      clips: [clip('@1', 2, 'in'), clip('@2', 2, 'right', 'slide'), clip('@3', 2, 'in', 'slide'), clip('@4', 2, 'left', 'slide'), clip('@5', 2, 'out', 'fade')],
      layers: (k) => [
        T('Fresh at the counter', 80, 160, 920, 120, { font: '@display', size: 82, color: '#FFFFFF', shadow: 55, t0: 0.2, t1: 3.6, anim: 'drop' }),
        T('Iced latte', 80, 1600, 600, 90, { size: 44, weight: 500, color: '@ink', bg: '@light', radius: 45, pad: 18, valign: 'middle', align: 'center', t0: 2.2, t1: 3.9, anim: 'slide' }),
        T('Cheesecake', 80, 1600, 600, 90, { size: 44, weight: 500, color: '@ink', bg: '@light', radius: 45, pad: 18, valign: 'middle', align: 'center', t0: 4.2, t1: 5.9, anim: 'slide' }),
        T('Cappuccino', 80, 1600, 600, 90, { size: 44, weight: 500, color: '@ink', bg: '@light', radius: 45, pad: 18, valign: 'middle', align: 'center', t0: 6.2, t1: 7.9, anim: 'slide' }),
        T('See the menu at {website}', 90, 1680, 900, 110, { size: 44, weight: 500, color: '#FFFFFF', bg: '@accent', radius: 55, pad: 24, valign: 'middle', t0: 8.2, anim: 'pop', link: k.links.menu }),
      ] },
    { id: 'r-cake', name: 'Cake reveal', cat: 'Cakes', theme: 'blush', fx: 'sparkle', fadeOut: true,
      clips: [clip('@1', 3, 'out'), clip('@2', 3.5, 'in', 'flash'), clip('@3', 3.5, 'up', 'fade')],
      layers: (k) => [
        T('Dream it.', 0, 760, 1080, 150, { font: '@script', size: 150, color: '#FFFFFF', shadow: 50, t0: 0.2, t1: 2.9, anim: 'rise' }),
        T('We bake it.', 0, 760, 1080, 150, { font: '@script', size: 150, color: '#FFFFFF', shadow: 50, t0: 3.1, t1: 6.2, anim: 'rise' }),
        T('Custom cakes · 4 hours’ notice', 90, 1560, 900, 70, { size: 42, weight: 500, color: '@ink', bg: '@light', radius: 35, pad: 14, valign: 'middle', t0: 6.6, anim: 'pop' }),
        T('Order at {website}/cake', 0, 1680, 1080, 60, { size: 38, color: '#FFFFFF', shadow: 60, t0: 7, anim: 'fade', link: k.links.website }),
      ] },
    { id: 'r-order', name: 'Order in 3 taps', cat: 'Ordering', theme: 'ivory', fx: 'none',
      clips: [clip('@1', 2.5, 'in'), clip('@2', 2.5, 'left', 'wipe'), clip('@3', 2.5, 'right', 'wipe'), clip('@4', 2.5, 'out', 'fade')],
      layers: (k) => [
        T('Hungry?', 0, 300, 1080, 140, { font: '@display', size: 120, color: '#FFFFFF', shadow: 55, t0: 0.2, t1: 2.3, anim: 'pop' }),
        T('1  Open the website', 90, 1580, 900, 100, { size: 46, weight: 500, color: '@ink', bg: '@light', radius: 50, pad: 20, valign: 'middle', t0: 2.6, t1: 4.8, anim: 'slide' }),
        T('2  Pick your favourites', 90, 1580, 900, 100, { size: 46, weight: 500, color: '@ink', bg: '@light', radius: 50, pad: 20, valign: 'middle', t0: 5.1, t1: 7.3, anim: 'slide' }),
        T('3  We bring it to you', 90, 1580, 900, 100, { size: 46, weight: 500, color: '@ink', bg: '@light', radius: 50, pad: 20, valign: 'middle', t0: 7.6, anim: 'slide' }),
        T('{website}', 0, 1730, 1080, 60, { size: 40, ls: 8, color: '#FFFFFF', shadow: 60, t0: 7.8, anim: 'type', link: k.links.website }),
      ] },
    { id: 'r-cosy', name: 'Cosy corner', cat: 'Cafe', theme: 'espresso', fx: 'lights', fadeOut: true,
      clips: [clip('@1', 3.4, 'in'), clip('@2', 3.3, 'out', 'fade'), clip('@3', 3.3, 'in', 'fade')],
      layers: () => [
        T('Your cosy corner', 0, 820, 1080, 150, { font: '@script', size: 140, color: '#F3D98B', shadow: 50, t0: 0.5, t1: 5.5, anim: 'fade' }),
        T('in Sigreni, Hetauda', 0, 980, 1080, 70, { font: '@display', size: 56, color: '#FFFFFF', shadow: 50, t0: 1, t1: 5.5, anim: 'fade' }),
        Lg(465, 1580, 150, 156, { color: '#F3D98B', t0: 7, anim: 'zoom' }),
        T('Open 7 AM to 8 PM', 0, 1760, 1080, 60, { size: 40, color: '#FFFFFF', t0: 7.4, anim: 'rise' }),
      ] },
    { id: 'r-quick', name: 'Quick cuts', cat: 'Cafe', theme: 'minimal', fx: 'none',
      clips: [clip('@1', 1.25, 'in'), clip('@2', 1.25, 'out', 'cut'), clip('@3', 1.25, 'in', 'cut'), clip('@4', 1.25, 'out', 'cut'), clip('@5', 1.25, 'in', 'cut'), clip('@6', 1.25, 'out', 'cut'), clip('@1', 2.5, 'in', 'flash')],
      layers: (k) => [
        T('PICK ME CAFE', 0, 880, 1080, 120, { font: '@display', size: 100, ls: 20, color: '#FFFFFF', shadow: 60, t0: 7.6, anim: 'zoom' }),
        T('{website}', 0, 1010, 1080, 60, { size: 40, ls: 10, color: '#FFFFFF', shadow: 60, t0: 8, anim: 'fade', link: k.links.website }),
      ] },
    { id: 'r-newyear', name: 'New Year countdown', cat: 'New Year', theme: 'newyear', fx: 'confetti', fadeOut: true,
      clips: [clip('@1', 2.5, 'in'), clip('@2', 2.5, 'out', 'fade'), clip('@3', 2.5, 'in', 'zoom'), clip('@4', 2.5, 'out', 'flash')],
      layers: () => [
        T('3', 0, 760, 1080, 300, { font: '@display', size: 300, color: '#F4DC8A', shadow: 50, t0: 0.2, t1: 2.2, anim: 'zoom' }),
        T('2', 0, 760, 1080, 300, { font: '@display', size: 300, color: '#F4DC8A', shadow: 50, t0: 2.7, t1: 4.7, anim: 'zoom' }),
        T('1', 0, 760, 1080, 300, { font: '@display', size: 300, color: '#F4DC8A', shadow: 50, t0: 5.2, t1: 7.2, anim: 'zoom' }),
        T('Happy New Year', 0, 760, 1080, 160, { font: '@script', size: 150, color: '#F4DC8A', shadow: 50, t0: 7.6, anim: 'pop' }),
        T('2027 · Pick Me Cafe', 0, 940, 1080, 70, { font: '@display', size: 56, ls: 10, color: '#FFFFFF', shadow: 50, t0: 8, anim: 'rise' }),
      ] },
  ];

  /* ---------- Phase 5: intros, outros and frames for reels ----------
   * An intro or outro is one shot (a clip) plus the items that belong to it. Times on the items are seconds into the shot.
   * Words use the brand kit ({name}, {address}, {phone}, {website}, {hours}, {instagram}, {tiktok}) so they follow the Brand tab.
   * The studio ties the items to the shot when it puts the part in the reel (clip.role 'intro' or 'outro'). */
  const pc = (fill, dur, o) => Object.assign({ type: 'color', fill, dur: dur || 2.5, motion: 'none', trans: 'fade', adj: {}, crop: { zoom: 1, x: 0.5, y: 0.5 } }, o || {});
  const pi = (dur, motion) => ({ type: 'image', src: '@1', dur: dur || 2.5, motion: motion || 'in', trans: 'fade', adj: { exposure: 4, vibrance: 10 }, crop: { zoom: 1, x: 0.5, y: 0.5 } });
  const INTROS = [
    { id: 'i-cream', name: 'Logo on cream', make: () => ({ clip: pc('@bg', 2.5), layers: [
      Lg(390, 640, 300, 312, { color: '@gold', t0: 0.1, anim: 'pop' }),
      T('{name}', 60, 1000, 960, 110, { font: '@display', size: 92, color: '@ink', t0: 0.5, anim: 'rise' }),
      T('COFFEE · CAKES · ICE CREAM', 60, 1130, 960, 50, { size: 32, weight: 500, ls: 30, color: '@muted', t0: 0.9, anim: 'fade' }),
    ] }) },
    { id: 'i-dark', name: 'Logo on dark', make: () => ({ clip: pc('@dark', 2.5), layers: [
      Lg(400, 650, 280, 291, { color: '@gold', t0: 0.1, anim: 'zoom' }),
      L(390, 1000, 300, { stroke: '@gold', strokeW: 2, ends: 'diamond', t0: 0.6, anim: 'fade' }),
      T('{name}', 60, 1040, 960, 110, { font: '@display', size: 88, color: '@light', t0: 0.7, anim: 'rise' }),
    ] }) },
    { id: 'i-photo', name: 'Photo with name', make: () => ({ clip: pi(3, 'in'), layers: [
      R(0, 1100, 1080, 820, { fill: 'rgba(20,10,0,0)', grad: { c2: 'rgba(20,10,0,0.8)', angle: 180 } }),
      T('{name}', 60, 1400, 960, 180, { font: '@script', size: 160, color: '#FFFFFF', shadow: 50, t0: 0.3, anim: 'rise' }),
      T('{address}', 60, 1600, 960, 60, { size: 40, ls: 6, color: '#FFFFFF', shadow: 50, t0: 0.8, anim: 'fade' }),
    ] }) },
    { id: 'i-today', name: 'Today at Pick Me', make: () => ({ clip: pi(2.5, 'out'), layers: [
      T('Today at', 60, 720, 960, 160, { font: '@script', size: 140, color: '#FFFFFF', shadow: 55, t0: 0.2, anim: 'rise' }),
      T('{name}', 60, 880, 960, 120, { font: '@display', size: 100, color: '#FFFFFF', shadow: 55, t0: 0.6, anim: 'rise' }),
    ] }) },
    { id: 'i-offer', name: 'Offer of the day', make: () => ({ clip: pc('@accent', 3, { grad: { c2: '@gold', angle: 160 } }), layers: [
      T('OFFER OF THE DAY', 60, 640, 960, 60, { size: 40, weight: 600, ls: 30, color: '#FFFFFF', t0: 0.1, anim: 'fade' }),
      T('20% off', 60, 740, 960, 230, { font: '@display', size: 210, color: '#FFFFFF', shadow: 30, t0: 0.4, anim: 'pop' }),
      T('on every cake, today only', 60, 1000, 960, 70, { size: 48, color: '#FFFFFF', t0: 0.9, anim: 'rise' }),
      T('{name}', 60, 1700, 960, 60, { size: 36, ls: 10, color: '#FFF7E8', t0: 1.2, anim: 'fade' }),
    ] }) },
    { id: 'i-new', name: 'New on the menu', make: () => ({ clip: pc('@surface', 2.5), layers: [
      T('NEW', 400, 640, 280, 100, { size: 52, weight: 700, ls: 30, color: '#FFFFFF', bg: '@red', radius: 50, valign: 'middle', t0: 0.1, anim: 'pop' }),
      T('on the menu', 60, 780, 960, 150, { font: '@script', size: 130, color: '@accent', t0: 0.4, anim: 'rise' }),
      T('Your new item', 60, 960, 960, 110, { font: '@display', size: 86, color: '@ink', t0: 0.8, anim: 'rise' }),
    ] }) },
    { id: 'i-festival', name: 'Festival greeting', make: () => ({ clip: pc('@red', 3, { grad: { c2: '#5E1218', angle: 180 } }), layers: [
      Ic('snowflake', 140, 520, 110, { color: '#FFFFFF', opacity: 0.8, t0: 0.1, anim: 'fade' }),
      Ic('snowflake', 830, 1300, 110, { color: '#FFFFFF', opacity: 0.8, t0: 0.1, anim: 'fade' }),
      T('Merry Christmas', 40, 760, 1000, 200, { font: '@script', size: 170, color: '#FFF4DE', shadow: 30, t0: 0.3, anim: 'rise' }),
      T('from all of us at {name}', 60, 1000, 960, 70, { size: 46, color: '#F3D98B', t0: 0.9, anim: 'fade' }),
    ] }) },
    { id: 'i-title', name: 'Plain title', make: () => ({ clip: pc('@dark', 2), layers: [
      T('Your title here', 60, 860, 960, 200, { font: '@display', size: 96, color: '@light', t0: 0.2, anim: 'rise' }),
    ] }) },
  ];
  const OUTROS = [
    { id: 'o-contact', name: 'Address and phone', make: () => ({ clip: pc('@dark', 3), layers: [
      Lg(430, 560, 220, 229, { color: '@gold', t0: 0.1, anim: 'pop' }),
      T('{name}', 60, 840, 960, 100, { font: '@display', size: 80, color: '@light', t0: 0.4, anim: 'rise' }),
      Ic('pin', 220, 1010, 56, { color: '@gold', t0: 0.8, anim: 'fade' }),
      T('{address}', 290, 1010, 620, 56, { size: 42, align: 'left', valign: 'middle', color: '@light', t0: 0.8, anim: 'fade' }),
      Ic('phone', 220, 1100, 56, { color: '@gold', t0: 1.1, anim: 'fade' }),
      T('{phone}', 290, 1100, 620, 56, { size: 42, align: 'left', valign: 'middle', color: '@light', t0: 1.1, anim: 'fade' }),
    ] }) },
    { id: 'o-order', name: 'Order online with QR', make: (k) => ({ clip: pc('@bg', 3), layers: [
      T('Order on', 60, 520, 960, 140, { font: '@script', size: 120, color: '@accent', t0: 0.1, anim: 'rise' }),
      T('{website}', 60, 670, 960, 90, { font: '@display', size: 70, color: '@ink', t0: 0.4, anim: 'rise', link: k.links.website }),
      Q(qrLink(k), 365, 860, 350, { t0: 0.8, anim: 'pop', link: qrLink(k) }),
      T('Scan to order', 60, 1240, 960, 60, { size: 40, weight: 500, color: '@muted', t0: 1, anim: 'fade' }),
    ] }) },
    { id: 'o-hours', name: 'Opening hours', make: () => ({ clip: pc('@surface', 2.5), layers: [
      Ic('coffee', 470, 600, 140, { color: '@accent', t0: 0.1, anim: 'pop' }),
      T('OPEN EVERY DAY', 60, 820, 960, 60, { size: 44, weight: 600, ls: 30, color: '@muted', t0: 0.4, anim: 'fade' }),
      T('{hours}', 60, 910, 960, 120, { font: '@display', size: 76, color: '@ink', t0: 0.7, anim: 'rise' }),
      T('{address}', 60, 1060, 960, 60, { size: 40, color: '@muted', t0: 1, anim: 'fade' }),
    ] }) },
    { id: 'o-follow', name: 'Follow us', make: (k) => ({ clip: pc('@ink', 2.5), layers: [
      T('Follow us', 60, 640, 960, 160, { font: '@script', size: 140, color: '@gold', t0: 0.1, anim: 'rise' }),
      Ic('instagram', 230, 900, 70, { color: '@light', t0: 0.5, anim: 'fade', link: k.links.instagram }),
      T('{instagram}', 320, 900, 600, 70, { size: 46, align: 'left', valign: 'middle', color: '@light', t0: 0.5, anim: 'fade', link: k.links.instagram }),
      Ic('tiktok', 230, 1010, 70, { color: '@light', t0: 0.8, anim: 'fade', link: k.links.tiktok }),
      T('{tiktok}', 320, 1010, 600, 70, { size: 46, align: 'left', valign: 'middle', color: '@light', t0: 0.8, anim: 'fade', link: k.links.tiktok }),
    ] }) },
    { id: 'o-thanks', name: 'Thank you', make: () => ({ clip: pc('@bg', 2.5), layers: [
      T('Thank you', 60, 760, 960, 190, { font: '@script', size: 170, color: '@accent', t0: 0.1, anim: 'rise' }),
      T('See you soon at {name}', 60, 980, 960, 70, { size: 46, color: '@ink', t0: 0.6, anim: 'fade' }),
    ] }) },
    { id: 'o-logo', name: 'Logo only', make: () => ({ clip: pc('@dark', 2), layers: [
      Lg(365, 770, 350, 364, { color: '@gold', t0: 0.1, anim: 'zoom' }),
    ] }) },
  ];
  /* A frame sits around every shot of the reel: the shots are drawn inside doc.win (a rounded window), the frame's
   * items are whole-reel items marked part: 'frame'. "Christmas film" copies the Editor page's slim frame of 16 Dec
   * (pickme-social/christmas-video/engine/v2.py): top band 212 px, bottom band 188 px, 20 px sides, so the window is
   * 1040 x 1520 on a 1080 x 1920 reel (79% of the height); the garland is half its old height (100 px, two mirrored
   * half-size copies); "Merry Christmas" sits between the garland and the window; the bottom band has the order line
   * and the two store badges only (no location, gift, tree or social line). Sizes scale with the reel's width. */
  const FRAMES = [
    { id: 'f-xmas', name: 'Christmas film', make: (k, W, H) => {
      const u = W / 1080;
      const top = Math.round(212 * u), bot = Math.round(188 * u), mx = Math.round(20 * u);
      const red = '#BC0F1C', pad = Math.round(14 * u);
      const win = { x: mx, y: top, w: W - 2 * mx, h: H - top - bot, r: Math.round(30 * u) };
      const by = H - bot + Math.round(122 * u);
      const bw = Math.round(250 * u), bh = Math.round(74 * u), gap = Math.round(22 * u);
      const badge = (x, small, big, gid) => [
        R(x, by - bh / 2, bw, bh, { fill: '#111111', radius: Math.round(14 * u), name: big, link: k.links.app, gid }),
        T(small, x + 10 * u, by - bh / 2 + 9 * u, bw - 20 * u, 22 * u, { size: Math.round(17 * u), color: '#FFFFFF', name: big, gid }),
        T(big, x + 10 * u, by - bh / 2 + 30 * u, bw - 20 * u, 36 * u, { size: Math.round(30 * u), weight: 600, color: '#FFFFFF', name: big, gid }),
      ];
      return { win, bg: '#FBF6EE', bgGrad: { c2: '#F6E9DE', angle: 180 }, layers: [
        R(0, 0, W, top, { fill: 'rgba(188,15,28,0.10)', grad: { c2: 'rgba(188,15,28,0)', angle: 180 }, name: 'Red glow' }),
        R(0, H - bot, W, bot, { fill: 'rgba(31,77,50,0)', grad: { c2: 'rgba(31,77,50,0.08)', angle: 180 }, name: 'Green glow' }),
        R(win.x - pad, win.y - pad, win.w + 2 * pad, win.h + 2 * pad, { fill: '', stroke: '@gold', strokeW: pad, radius: win.r + pad, name: 'Gold border' }),
        R(win.x - 3 * u, win.y - 3 * u, win.w + 6 * u, win.h + 6 * u, { fill: '', stroke: red, strokeW: Math.max(2, Math.round(4 * u)), radius: win.r + 3 * u, name: 'Red line' }),
        I('/img/studio/garland-slim.png', -Math.round(22 * u), -Math.round(23 * u), Math.round(1124 * u), Math.round(100 * u), { fit: 'cover', name: 'Garland' }),
        T('Merry Christmas', 0, Math.round(71 * u), W, Math.round(140 * u), { font: 'Allura', size: Math.round(110 * u), color: red, valign: 'middle', name: 'Merry Christmas' }),
        T('ORDER ONLINE  ·  {website}', 0, H - bot + Math.round(26 * u), W, Math.round(44 * u), { font: 'Jost', weight: 600, size: Math.round(36 * u), ls: 6, color: red, valign: 'middle', link: k.links.website, name: 'Order line' }),
      ].concat(badge(W / 2 - bw - gap / 2, 'Download on the', 'App Store', 'g-frame-ios'), badge(W / 2 + gap / 2, 'GET IT ON', 'Google Play', 'g-frame-play')) };
    } },
  ];

  window.StudioTemplates = { SIZES, LOOKS, PHOTO, REELS, HEADERS, FOOTERS, TEXTS, defaultKit, INTROS, OUTROS, FRAMES, T, I, R, E, L, Ic, Lg, Q, G };
})();
