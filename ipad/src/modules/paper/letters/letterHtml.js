// The A4 letter as HTML: the same letterhead, sizes and places as the website's Letters page (public/css/letters.css).
import { useMemo } from 'react';
import { pageHtml } from '../page/frame';
import { dataUrl, fontCss, textOf, useFile } from '../page/files';
import { FIRST, OPTS, placeOf, stampOf } from './model';

const CSS = `
.sheet { --gold: #a8842c; --gold-2: #d9c48f; --ink: #2a2422; }
.lt-page { width: 210mm; min-height: var(--h); padding: 12mm 18mm 0; display: flex; flex-direction: column; position: relative; color: var(--ink); font: 15px/1.45 'Jost', sans-serif; }
.lt-head { display: flex; align-items: center; gap: 5mm; padding-bottom: 3.5mm; } .lt-mark { width: 22mm; height: 22mm; flex: none; display: block; }
.lt-div { width: .35mm; align-self: stretch; margin: 1.5mm 0; background: linear-gradient(var(--gold), var(--gold-2)); } .lt-name { flex: 1; min-width: 0; }
.lt-name h1 { margin: 0; font: 600 25pt/1 'Cormorant Garamond', Georgia, serif; letter-spacing: .24em; white-space: nowrap; }
.lt-tag { margin-top: 2.2mm; font: italic 400 13.5pt/1 'Cormorant Garamond', Georgia, serif; color: var(--gold); }
.lt-contact { text-align: right; font: 400 8.4pt/1.62 'Jost', sans-serif; color: #4a4544; white-space: nowrap; } .lt-contact b { font-weight: 500; color: var(--gold); }
.lt-rule { height: 1.6mm; border-top: .55mm solid var(--gold); border-bottom: .2mm solid var(--gold-2); margin-bottom: 9mm; }
.lt-text { flex: 1; font: var(--fs, 12pt)/1.55 'Times New Roman', Tinos, 'Liberation Serif', Georgia, serif; color: #1d1a19; overflow-wrap: break-word; }
.lt-meta { display: flex; justify-content: space-between; gap: 10mm; margin-bottom: 7mm; } .lt-to { margin-bottom: 6mm; } .lt-subject { font-weight: 700; margin-bottom: 6mm; }
.lt-letter p { margin: 0 0 3.5mm; min-height: 1em; } .lt-letter ul, .lt-letter ol { margin: 0 0 3.5mm; padding-left: 7mm; }
.lt-sign { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 9mm; } .lt-who { width: 100mm; } .lt-close { margin-bottom: 2mm; } .lt-sigbox { height: 24mm; position: relative; }
.lt-sig, .lt-stamp { position: absolute; height: auto; mix-blend-mode: multiply; -webkit-user-drag: none; -webkit-touch-callout: none; } .lt-stamp { object-fit: contain; }
.lt-line { width: 72mm; border-top: .25mm solid #333; padding-top: 1.2mm; font-size: .917em; } .lt-details { margin-top: 4mm; line-height: 1.45; }
.lt-stampbox { width: 58mm; position: relative; margin-bottom: 27mm; } .lt-stampbox .lt-line { width: auto; }
.ink-black .lt-sig, .ink-black .lt-stamp { filter: grayscale(1) brightness(.35); }
.lt-none { position: absolute; left: 0; bottom: 2mm; font: 9pt 'Jost', sans-serif; color: #b0a07a; } .lt-stampbox .lt-none { bottom: 8mm; } .is-print .lt-none { display: none; }
.lt-foot { margin-top: 8mm; padding: 2.8mm 0 7mm; border-top: .2mm solid #e5d6ad; text-align: center; font: 400 7.6pt/1 'Jost', sans-serif; letter-spacing: .12em; color: var(--gold); }
[data-k]:empty { min-width: 12mm; min-height: 1em; }
`;
// have = { sig, stamp }: whether those pictures exist. The pictures themselves stand as @@sig and @@stamp.
export function letterSheet(doc, opts, have) {
  const d = { ...FIRST, ...doc }, o = { ...OPTS, ...opts }, s = placeOf(d, 'sigPos'), t = placeOf(d, 'stampPos');
  const part = (k, tag = 'div', cls = '') => `<${tag} data-k="${k}"${cls ? ` class="${cls}"` : ''}>${d[k] || ''}</${tag}>`;
  const sig = have.sig ? `<img class="lt-sig" data-drag="sigPos" alt="" src="@@sig" style="left:${4 + s.x}mm;bottom:${-4 - s.y}mm;width:${0.48 * s.size}mm">` : '<span class="lt-none">No signature picture yet</span>';
  const w = 0.37 * t.size;
  const stamp = have.stamp ? `<img class="lt-stamp" data-drag="stampPos" alt="" src="@@stamp" style="right:${-3 - t.x}mm;bottom:${-9 - t.y}mm;width:${w}mm;height:${w}mm;transform:rotate(${o.stampKind === 'scan' ? -4 : -9}deg);opacity:${o.stampKind === 'scan' ? 0.95 : 0.9}">` : '<span class="lt-none">No stamp picture yet</span>';
  return `<div class="sheet"><div class="lt-page${o.ink === 'black' ? ' ink-black' : ''}">`
    + `<header class="lt-head"><img class="lt-mark" src="@@mark" alt=""><div class="lt-div"></div><div class="lt-name">${part('lhName', 'h1')}${part('lhTag', 'div', 'lt-tag')}</div>${part('lhContact', 'div', 'lt-contact')}</header><div class="lt-rule"></div>`
    + `<div class="lt-text"><div class="lt-meta"><div>${part('refLabel', 'span')} ${part('ref', 'span')}</div><div>${part('dateLabel', 'span')} ${part('date', 'span')}</div></div>`
    + `${part('to', 'div', 'lt-to')}<div class="lt-subject">${part('subjectLabel', 'span')} ${part('subject', 'span')}</div>${part('text', 'div', 'lt-letter')}`
    + `<div class="lt-sign"><div class="lt-who">${part('close', 'div', 'lt-close')}<div class="lt-sigbox">${o.sig === false ? '' : sig}</div>${part('sigLabel', 'div', 'lt-line')}${part('details', 'div', 'lt-details')}</div>`
    + `<div class="lt-stampbox">${o.stamp === false ? '' : stamp}${part('stampLabel', 'div', 'lt-line')}</div></div></div>${part('foot', 'footer', 'lt-foot')}</div></div>`;
}
const FACES = [{ font: 'Cormorant Garamond', weight: 600 }, { font: 'Cormorant Garamond', weight: 400, italic: true }, { font: 'Jost', weight: 400 }, { font: 'Jost', weight: 500 }];
async function files(sig, stamp) {
  const [fonts, mark, a, b] = await Promise.all([fontCss(FACES), textOf('/img/pickme-mark.svg'), sig ? dataUrl(sig) : '', stamp ? dataUrl(stamp) : '']);
  return { css: CSS, fonts, files: { mark: `data:image/svg+xml,${encodeURIComponent(mark.replace(/fill="#[0-9a-fA-F]{3,8}"/g, 'fill="#3b3536"'))}`, sig: a, stamp: b } };
}
// The letter ready to show and print. l = { ref, doc, opts }, assets = the addresses of the signature and the stamps.
export function useLetterPage(l, assets) {
  const sig = (assets && assets.signature) || '', stamp = assets ? stampOf(assets, { ...OPTS, ...((l && l.opts) || {}) }) : '';
  const { data, error, again, fresh } = useFile(() => files(sig, stamp), assets ? `letter ${sig} ${stamp}` : '');
  const body = useMemo(() => (l && l.doc ? letterSheet(l.doc, l.opts, { sig, stamp }) : ''), [l && l.doc, l && l.opts, sig, stamp]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = `Letter ${String((l && l.ref) || '').replace(/\//g, '-')}`.trim();
  return { parts: data, body, error, again, ready: Boolean(data && fresh && body), name, html: () => pageHtml({ ...data, title: name }, body) };
}
