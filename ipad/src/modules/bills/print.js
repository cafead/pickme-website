// Paper and PDF of a list of rows (rows.js). One page style for both: a receipt in the middle of a sheet of A4, and the whole
// width on a receipt printer that speaks AirPrint.
import { printHtml, sharePdf } from '../../core/out';
import { asData, logoMm, logoUrl, MARK_PART } from './logo';

const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font:13px/1.45 -apple-system,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#000;background:#fff}
.rc{max-width:80mm;margin:0 auto}
.rc.w58{max-width:58mm;font-size:11.5px}
.logo{text-align:center;margin-bottom:8px}
.mark{display:inline-block;overflow:hidden}
.mark img,.own img{width:100%;display:block}
.own{margin:0 auto;max-width:100%}
.words{font-family:Georgia,"Times New Roman",serif;font-weight:600;letter-spacing:.14em;font-size:19px;line-height:1.3;margin-top:4px}
h3{font-size:19px;text-align:center}
.c{text-align:center}
.b{text-align:center;font-weight:700;margin-top:6px}
hr{border:0;border-top:1px solid #999;margin:9px 0}
.two{display:flex;justify-content:space-between;gap:12px}
.two span:last-child{text-align:right;font-variant-numeric:tabular-nums}
.item{padding:3px 0;break-inside:avoid}
.item .n{font-weight:600}
.item small{color:#444;font-size:12px}
.big{font-weight:700;font-size:19px;padding:6px 0 2px}
.photo{display:block;width:62mm;max-width:100%;margin:12px auto 8px;border-radius:2mm}
p{min-height:1.45em}`;

async function logoHtml(setup) {
  const mm = logoMm(setup); const words = String(setup.logoText || '').trim();
  const src = await asData(logoUrl(setup)).catch(() => logoUrl(setup));
  const w = Math.round(mm * 0.6); // the round mark is narrower than the words under it
  const pic = setup.logo ? `<div class="own" style="width:${mm}mm"><img src="${esc(src)}"></div>` : `<div class="mark" style="width:${w}mm;height:${(w * MARK_PART).toFixed(1)}mm"><img src="${esc(src)}"></div>`;
  return `<div class="logo">${pic}${words ? `<div class="words">${esc(words)}</div>` : ''}</div>`;
}
export async function pageHtml(rows, setup, { photo = '', title = 'Pick Me Cafe' } = {}) {
  const pair = (r, c) => `<div class="two${c || ''}"><span>${esc(r[1])}</span><span>${esc(r[2])}</span></div>`;
  const logo = rows.some((r) => r[0] === 'logo') ? await logoHtml(setup) : '';
  const draw = {
    logo: () => logo, photo: () => (photo ? `<img class="photo" src="${photo}">` : ''), title: (r) => `<h3>${esc(r[1])}</h3>`, c: (r) => `<p class="c">${esc(r[1])}</p>`, b: (r) => `<p class="b">${esc(r[1])}</p>`, rule: () => '<hr>',
    two: (r) => pair(r), big: (r) => pair(r, ' big'), text: (r) => `<p>${esc(r[1]) || '&nbsp;'}</p>`,
    item: (r) => `<div class="item"><div class="n">${esc(r[1])}</div>${r[5] ? `<small>${esc(r[5])}</small>` : ''}<div class="two"><span>${esc(r[2])} x ${esc(r[3])}</span><span>${esc(r[4])}</span></div></div>`,
  };
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><div class="rc${setup.paper === 58 ? ' w58' : ''}">${rows.map((r) => draw[r[0]](r)).join('')}</div></body></html>`;
}
export const printRows = async (rows, setup, more) => printHtml(await pageHtml(rows, setup, more));
// A PDF as narrow as a receipt and as long as its words need (about: a little empty space at the end does no harm).
export async function pdfRows(rows, setup, name, more = {}) {
  const wrap = (s, n) => Math.ceil(String(s || ' ').length / n);
  const tall = rows.reduce((h, r) => h + ({ logo: 0, rule: 19, title: 27, big: 38, photo: more.photo ? 230 : 0, item: 25 + wrap(r[1], 38) * 19 + (r[5] ? 18 : 0) }[r[0]] ?? wrap(`${r[1]}${r[2] ? `   ${r[2]}` : ''}`, 40) * 19), 0);
  const height = Math.round(tall + logoMm(setup) * 2.6 + 110);
  return sharePdf(await pageHtml(rows, setup, more), name, { width: 340, height: Math.max(420, height), margins: { top: 20, bottom: 20, left: 20, right: 20 } });
}
