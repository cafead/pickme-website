// The QR cards for the tables (and one for Google reviews) as A4 pages: 9, 4 or 1 card on a page, with lines to cut along.
import { get } from '../../../core/api';
import { esc, pageHtml } from '../page/frame';
import { fontCss } from '../page/files';

export const SIZES = [['9', '9'], ['4', '4'], ['1', '1']];
const GRID = { 9: [3, 3, 8, 12], 4: [2, 2, 10, 14], 1: [1, 1, 0, 28] };
const CSS = `
.qr-page { display: grid; width: 100%; height: 100%; }
.qr { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; border: .3mm dashed #c9c0ae; border-radius: 4mm; overflow: hidden; color: #2a2422; break-inside: avoid; min-width: 0; min-height: 0; }
.qr svg { display: block; width: 74%; height: auto; } .qr b { font: 400 1em/1.1 'Marcellus', Georgia, serif; margin-top: .5em; } .qr span { font: 400 .52em/1.3 'Jost', sans-serif; margin-top: .3em; padding: 0 6%; }
.qr-9 .qr { font-size: 17pt; } .qr-4 .qr { font-size: 26pt; } .qr-1 .qr { font-size: 50pt; border-color: transparent; } .qr-1 .qr svg { width: 84%; }
`;
export const linkOf = (base, n) => `${base.trim().replace(/\/+$/, '')}/?table=${n}`;
export const cardsOf = (base, n, google) => [...Array.from({ length: n }, (_, i) => ({ id: String(i + 1), title: `Table ${i + 1}`, text: 'Scan to see the menu and order', link: linkOf(base, i + 1) })), ...(google ? [{ id: 'google', title: 'Enjoyed your visit?', text: 'Scan to review us on Google', link: google }] : [])];

const made = new Map(); // a code never changes for the same address
export function qrOf(link) {
  if (!made.has(link)) { const p = get(`/api/admin/qr?text=${encodeURIComponent(link)}`).then((r) => String(r.text || '').replace(/^<\?xml[^>]*>\s*/, '')); made.set(link, p); p.catch(() => made.delete(link)); }
  return made.get(link);
}
export const cardParts = async () => ({ css: CSS, fonts: await fontCss([{ font: 'Marcellus', weight: 400 }, { font: 'Jost', weight: 400 }]), title: 'Table QR codes' });
export async function cardBody(cards, size) {
  const [cols, rows, gap, edge] = GRID[size]; const each = cols * rows;
  const codes = await Promise.all(cards.map((c) => qrOf(c.link)));
  const one = (c, i) => `<div class="qr">${codes[i]}<b>${esc(c.title)}</b><span>${esc(c.text)}</span></div>`;
  let out = '';
  for (let p = 0; p < cards.length; p += each) out += `<div class="sheet"><div class="qr-page qr-${size}" style="padding:${edge}mm;gap:${gap}mm;grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr));">${cards.slice(p, p + each).map((c, i) => one(c, p + i)).join('')}</div></div>`;
  return out;
}
export const cardPage = async (cards, size) => pageHtml(await cardParts(), await cardBody(cards, size));
