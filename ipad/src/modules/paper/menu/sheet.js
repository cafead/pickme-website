// The paper menu as HTML, exactly as the website's Print menu page draws it (public/js/print-menu.js, print-menu.css).
import { esc } from '../page/frame';
import { INK, LOGO, itemOf, look, priceText, round, rowName, sideOf } from './model';

export const MENU_CSS = `
.pm-dots { position: absolute; pointer-events: none; } .pm-dots--tl { top: 0; left: 0; } .pm-dots--br { right: 0; bottom: 0; transform: rotate(180deg); }
.pm-dots svg { display: block; } .pm-border { position: absolute; pointer-events: none; }
.pm-inner { position: absolute; overflow: hidden; } .pm-fit { transform-origin: top left; }
.pm-logo { display: flex; justify-content: center; } .pm-logo span { position: relative; display: block; } .pm-logo img { display: block; width: 100%; height: auto; } .pm-logo i { position: absolute; inset: 0; -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
.pm-cols { display: grid; align-items: start; } .pm-col { min-width: 0; display: flex; flex-direction: column; } .pm-sec { min-width: 0; }
.pm-big { display: flex; align-items: flex-start; } .pm-big > [data-k] { display: block; white-space: nowrap; }
.pm-side { writing-mode: vertical-rl; white-space: nowrap; margin-left: .12em; margin-top: .25em; }
.pm-dashline { display: flex; align-items: center; margin-top: .1em; } .pm-dash { display: inline-block; width: 1.5em; height: .26em; background: currentColor; margin-right: .18em; }
.pm-rows { display: flex; flex-direction: column; } .pm-row { display: grid; align-items: baseline; } .pm-row > span { min-width: 0; overflow-wrap: anywhere; } .pm-note { text-align: center; }
`;
const SERIFS = ['Rokkitt', 'Arvo', 'Roboto Slab', 'Zilla Slab', 'Bitter', 'Josefin Slab', 'Playfair Display', 'Cormorant Garamond', 'Marcellus', 'Alfa Slab One', 'DM Serif Display', 'Cinzel'];
const stack = (f) => `'${String(f || 'Jost').replace(/'/g, '')}', ${SERIFS.includes(f) ? 'Georgia, serif' : 'Arial, sans-serif'}`;
export const okColor = (c, fb) => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : fb);
const n = (v, fb = 0) => Number(v) || fb;
const one = (v, list) => (list.includes(v) ? v : list[0]);

// The faces the paper uses now, for page/files.js.
export function facesOf(P) {
  const out = new Map();
  const add = (l) => out.set(`${l.font}|${l.weight}|${Boolean(l.italic)}`, { font: l.font, weight: Number(l.weight) || 400, italic: Boolean(l.italic) });
  Object.keys(P.styles).forEach((role) => add(look(P, role)));
  Object.keys(P.over).forEach((key) => Object.keys(P.styles).forEach((role) => { const o = P.over[key]; if (o.font || o.weight || o.italic !== undefined) add(look(P, role, key)); }));
  return [...out.values()];
}
let dotKey = '', dotSvg = ''; // the same dots are not drawn again while she types
function dots(d) {
  const size = Math.max(10, n(d.size, 58)), step = Math.max(0.8, n(d.step, 1.9)), max = Math.max(0.1, n(d.dot, 0.75));
  const key = [size, step, max, d.color].join();
  if (key === dotKey) return dotSvg;
  let out = '';
  for (let x = step / 2; x < size; x += step) {
    for (let y = step / 2; y < size; y += step) {
      const t = Math.hypot(x, y) / size;
      if (t >= 1) continue;
      const r = max * Math.max(0, 1 - Math.abs(t - 0.38) / 0.62) ** 1.6; // a soft quarter ring that fades out
      if (r >= 0.06) out += `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r, 3)}"/>`;
    }
  }
  dotKey = key; dotSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}mm" height="${size}mm" viewBox="0 0 ${size} ${size}" fill="${okColor(d.color, '#BDBDBD')}">${out}</svg>`;
  return dotSvg;
}

// The logo stands as @@logo; page/frame.js puts the picture in.
export function menuSheet(d) {
  const P = d.printMenu, p = P.page, k = n(p.scale, 100) / 100;
  const css = (role, key) => { const l = look(P, role, key); return `font-family:${stack(l.font)};font-weight:${n(l.weight, 400)};font-size:${round(l.size * k, 3)}pt;color:${okColor(l.color, INK)};font-style:${l.italic ? 'italic' : 'normal'};text-transform:${l.upper ? 'uppercase' : 'none'};letter-spacing:${n(l.spacing) / 100}em;line-height:${n(l.line, 1.2)};`; };
  const text = (tag, role, key, words, extra = '', cls = '') => `<${tag} data-k="${esc(key)}"${cls ? ` class="${cls}"` : ''} style="${esc(css(role, key) + extra)}">${esc(words)}</${tag}>`;
  const shown = P.sections.filter((s) => s.show !== false);

  const section = (s, first) => {
    const tk = `s:${s.id}:title`, sk = `s:${s.id}:sub`, sub = String(s.sub || '').trim(), place = sub ? s.subStyle || 'none' : 'none';
    let head = `<div class="pm-big">${text('span', s.look === 'big' ? 'big' : 'small', tk, s.title)}${place === 'side' ? text('span', 'bigSub', sk, sub, '', 'pm-side') : ''}</div>`;
    if (place === 'dash') head += `<div class="pm-dashline" style="${esc(css('bigSub', sk))}"><i class="pm-dash"></i>${text('span', 'bigSub', sk, sub)}</div>`;
    if (place === 'below') head += text('div', 'tagline', sk, sub);
    const hl = p.headingLine || {}, rl = p.rowLine || {};
    const headStyle = `margin-bottom:${round(n(p.afterHeading) * k, 3)}mm;${hl.show ? `border-bottom:${n(hl.width, 0.5)}pt solid ${okColor(hl.color, INK)};padding-bottom:${n(hl.gap)}mm;` : ''}`;
    // "Line up prices": a section with fewer price columns keeps the columns of the widest one beside it.
    const cols = s.cols.length, pw = round(n(s.priceWidth, n(p.priceWidth, 17)) * k, 3);
    const slots = p.lineUp === false ? cols : Math.max(cols, ...shown.filter((x) => sideOf(x) === sideOf(s)).map((x) => x.cols.length));
    const grid = `grid-template-columns:minmax(0,1fr) repeat(${slots}, ${pw}mm);column-gap:1.5mm;`;
    const align = `text-align:${one(p.priceAlign, ['left', 'right', 'center'])};`;
    const line = rl.show ? `border-bottom:${n(rl.width, 0.3)}pt ${one(rl.style, ['dotted', 'dashed', 'solid'])} ${okColor(rl.color, '#D9D4CC')};padding-bottom:.6mm;` : '';
    let rows = '';
    if (s.cols.some((c) => String(c.label || '').trim())) rows += `<div class="pm-row" style="${grid}margin-bottom:${round(n(p.labelGap) * k, 3)}mm;"><span></span>${s.cols.map((c, j) => text('span', 'label', `s:${s.id}:c${j}`, c.label || '', align)).join('')}</div>`;
    for (const r of s.rows) {
      if (r.hide || (r.item && !itemOf(d, r))) continue;
      rows += `<div class="pm-row" style="${grid}${line}">${text('span', 'item', `r:${r.id}:n`, rowName(d, r))}${s.cols.map((c, j) => text('span', 'price', `r:${r.id}:p${j}`, priceText(d, r, s, j), align)).join('')}</div>`;
    }
    return `<section class="pm-sec" style="margin-top:${round(((first ? 0 : n(p.section)) + n(s.gap)) * k, 3)}mm;"><div style="${headStyle}">${head}</div><div class="pm-rows" style="gap:${round(n(p.row) * k, 3)}mm;">${rows}</div></section>`;
  };
  const b = p.border || {}, dt = p.dots || {}, L = P.logo || {}, split = Math.min(80, Math.max(20, n(p.split, 50)));
  const tint = okColor(L.color, INK), plain = tint.toLowerCase() === INK.toLowerCase() || /\.svg(\?|$)/i.test(L.src || '');
  const col = (side) => `<div class="pm-col">${shown.filter((s) => sideOf(s) === side).map((s, i) => section(s, i === 0)).join('')}</div>`;
  return `<div class="sheet" style="background:${okColor(p.paper, '#FFFFFF')};">`
    + (dt.show && dt.tl !== false ? `<div class="pm-dots pm-dots--tl">${dots(dt)}</div>` : '') + (dt.show && dt.br !== false ? `<div class="pm-dots pm-dots--br">${dots(dt)}</div>` : '')
    + (b.show ? `<div class="pm-border" style="inset:${n(b.inset)}mm;border:${n(b.width, 0.8)}pt ${one(b.style, ['solid', 'dashed', 'dotted', 'double'])} ${okColor(b.color, INK)};border-radius:${n(b.radius)}mm;"></div>` : '')
    + `<div class="pm-inner" style="top:${n(p.top)}mm;bottom:${n(p.bottom)}mm;left:${n(p.left)}mm;right:${n(p.right)}mm;"><div class="pm-fit">`
    + (L.show ? `<div class="pm-logo" style="margin-bottom:${round(n(L.gap) * k, 3)}mm;"><span data-k="logo" style="width:${round(n(L.width, 40) * k, 3)}mm;"><img src="@@logo" alt=""${plain ? '' : ' style="visibility:hidden"'}>${plain ? '' : `<i style="background:${tint};-webkit-mask-image:url(@@logo);mask-image:url(@@logo);"></i>`}</span></div>` : '')
    + `<div class="pm-cols" style="grid-template-columns:${split}fr ${100 - split}fr;column-gap:${n(p.gap)}mm;">${col('left')}${col('right')}</div>`
    + (P.note && P.note.show && String(P.note.text || '').trim() ? `<div class="pm-note" style="margin-top:${round(n(p.section, 4) * k, 3)}mm;">${text('div', 'note', 'note', P.note.text)}</div>` : '')
    + '</div></div></div>';
}
export const logoPath = (P) => (P.logo && P.logo.src) || LOGO;
