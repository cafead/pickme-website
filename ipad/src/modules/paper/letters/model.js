// What a letter is made of, and the way between its HTML (as the website keeps it) and the words in the text boxes.
import { BS } from '../../../core/bs';
import { today } from '../../../core/format';

// The very first letter. Later ones carry on from the last written letter (KEEP). The same as public/js/letters.js.
export const FIRST = {
  lhName: 'PICK ME CAFE',
  lhTag: 'Coffee · Cakes · Ice cream',
  lhContact: 'Sigreni, Hetauda-12, Makawanpur, Nepal<br><b>Phone</b> 9768578666<br>pickme.cafe2026@gmail.com · pickmecafe.com.np<br><b>Reg. No.</b> 10-14827 &nbsp;·&nbsp; <b>PAN</b> 153336241',
  refLabel: 'Ref. No.:', dateLabel: 'Date:', subjectLabel: 'Subject:',
  to: 'To,<br>The Manager<br>Company name<br>Address',
  subject: 'Write the subject here',
  text: '<p>Dear Sir/Madam,</p><p>Write the letter here.</p><p>Thank you.</p>',
  close: 'Yours faithfully,<br>For Pick Me Cafe',
  sigLabel: 'Signature',
  details: 'Name: Arpana Thapa Magar<br>Designation: Proprietor<br>Pick Me Cafe, Sigreni, Hetauda-12, Makawanpur',
  stampLabel: 'Company stamp',
  foot: 'PICK ME CAFE · Coffee · Cakes · Ice cream · pickmecafe.com.np',
};
const KEEP = ['lhName', 'lhTag', 'lhContact', 'refLabel', 'dateLabel', 'subjectLabel', 'close', 'sigLabel', 'details', 'stampLabel', 'foot', 'sigPos', 'stampPos'];
export const OPTS = { sig: true, stamp: true, ink: 'blue', stampKind: 'vector' };
export const LIST = () => `/api/admin/letters?year=${bsYear()}`;
export const pathOf = (id) => `/api/admin/letters/${id}`;
export const bsYear = () => (BS.toBS(today()) || { y: Number(today().slice(0, 4)) + 57 }).y;
// 2083/09/13 (28 December 2026)
export function todayLine() {
  const [y, m, d] = today().split('-').map(Number); const b = BS.toBS(today()); const two = (n) => String(n).padStart(2, '0');
  const en = `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`;
  return b ? `${b.y}/${two(b.m)}/${two(b.d)} (${en})` : en;
}
// A new letter: letterhead, labels, closing and name of the last written one; new words, number and date.
export function fresh(last, ref) {
  const doc = { ...FIRST };
  if (last && last.doc) for (const k of KEEP) if (last.doc[k] !== undefined) doc[k] = last.doc[k];
  return { doc: { ...doc, ref, date: todayLine() }, opts: { ...OPTS, ...((last && last.opts) || {}) } };
}
export const stampOf = (assets, o) => (o.stampKind === 'scan' ? assets.stampScan || assets.stamp : assets.stamp || assets.stampScan) || '';

/* ---------- words ---------- */
const ENTITIES = { '&nbsp;': '\u00a0', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
const plain = (s) => s.replace(/<[^>]*>/g, '').replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e]);
const MARKS = [['*', 'b|strong', 'b'], ['_', 'i|em', 'i'], ['~', 'u', 'u']];
// HTML to words: *bold*, _slanted_, ~underlined~, an empty line between paragraphs, "- " before a point.
export function toText(html) {
  let s = String(html || '').replace(/[ \t\r\n]+/g, ' ');
  s = s.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (m, li) => { let n = 0; return li.replace(/<li\b[^>]*>/gi, () => `<li>${n += 1}. `).replace(/<li>/g, '@li@') + '\n'; });
  for (const [mark, tags] of MARKS) {
    s = s.replace(new RegExp(`<(${tags})\\b[^>]*>([\\s\\S]*?)</\\1\\s*>`, 'gi'), (m, t, inner) => inner.split(/(<br\s*\/?>|<\/?(?:p|div|li)\b[^>]*>)/i).map((x) => (/^<(br|\/?p|\/?div|\/?li)/i.test(x) || !plain(x).trim() ? x : x.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${mark}$2${mark}$3`))).join(''));
  }
  s = s.replace(/<br\s*\/?>\s*<\/(p|div|li)>/gi, '</$1>').replace(/<br\s*\/?>\s*/gi, '\n')
    .replace(/<\/p>\s*/gi, '\n\n').replace(/\s*<div\b[^>]*>/gi, '\n').replace(/<\/(div|ul)>\s*/gi, '\n')
    .replace(/\s*<li\b[^>]*>\s*/gi, '\n- ').replace(/\s*@li@\s*/g, '\n').replace(/<\/li>/gi, '');
  return plain(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|[\s]+$/g, '');
}
const clean = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
function inline(t) {
  let s = clean(t);
  MARKS.forEach(([mark, , tag]) => { const m = `\\${mark}`; s = s.replace(new RegExp(`(^|[\\s(>"'/;])${m}(?=\\S)([^${m}\\n]*?\\S)${m}(?=$|[\\s).,:;!?"'<&/])`, 'g'), `$1<${tag}>$2</${tag}>`); });
  return s;
}
// Words to HTML. The letter's text has paragraphs and points; the other parts only lines.
export function toHtml(key, words) {
  const t = String(words).replace(/\r/g, '');
  if (key !== 'text') return t.split('\n').map(inline).join('<br>');
  const out = [];
  for (const part of t.split(/\n[ \t]*\n+/)) {
    let list = null;
    const lines = [];
    const flush = () => { if (lines.length) out.push(`<p>${lines.splice(0).join('<br>')}</p>`); if (list) { out.push(`<${list.tag}>${list.li.join('')}</${list.tag}>`); list = null; } };
    for (const line of part.split('\n')) {
      const m = /^\s*(?:([-•])|(\d{1,2})[.)])\s+(\S.*)$/.exec(line);
      if (!m) { if (list) flush(); if (line.trim() || lines.length) lines.push(inline(line)); continue; }
      const tag = m[1] ? 'ul' : 'ol';
      if (lines.length || (list && list.tag !== tag)) flush();
      list = list || { tag, li: [] };
      list.li.push(`<li>${inline(m[3])}</li>`);
    }
    flush();
  }
  return out.join('');
}
// Puts a mark round the chosen words (or the word the cursor is in), or takes it off again.
export function markWords(text, { start, end }, mark) {
  let a = start, b = end;
  if (a === b) { while (a > 0 && !/\s/.test(text[a - 1])) a -= 1; while (b < text.length && !/\s/.test(text[b])) b += 1; }
  while (a < b && /\s/.test(text[a])) a += 1;
  while (b > a && /\s/.test(text[b - 1])) b -= 1;
  const w = text.slice(a, b);
  if (!w) return text;
  if (w.length > 2 && w[0] === mark && w[w.length - 1] === mark) return text.slice(0, a) + w.slice(1, -1) + text.slice(b);
  if (text[a - 1] === mark && text[b] === mark) return text.slice(0, a - 1) + w + text.slice(b + 1);
  return text.slice(0, a) + w.split('\n').map((l) => (l.trim() ? l.replace(/^(\s*(?:[-•]|\d{1,2}[.)])\s+|\s*)(.*?)(\s*)$/, `$1${mark}$2${mark}$3`) : l)).join('\n') + text.slice(b);
}

/* ---------- where the signature and the stamp stand ---------- */
// Kept with the letter as "right,down,size": millimetres from their usual place, and their size in percent.
export function placeOf(doc, key) {
  const [x, y, size] = String((doc || {})[key] || '').split(',').map(Number);
  return { x: x || 0, y: y || 0, size: size || 100 };
}
const near = (n, a, b) => Math.round(Math.min(b, Math.max(a, n)) * 10) / 10;
export const placeText = ({ x, y, size }) => `${near(x, -150, 150)},${near(y, -250, 80)},${near(size, 30, 250)}`;
