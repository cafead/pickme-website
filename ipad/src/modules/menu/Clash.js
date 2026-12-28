// "Also changed on another device": when both changed the same box, or one deleted what the other changed, hers stays or nothing is
// thrown away, and this says what the other one had. The merge (merge.js) writes the list, the draft keeps it until she has read it.
import React from 'react';
import { rs } from '../../core/format';
import { Notice } from '../../ui';

const WORD = { price: 'price', prices: 'sizes', title: 'title', name: 'name', desc: 'description', text: 'text', note: 'note', image: 'photo', badge: 'badge', available: 'available', hidden: 'hidden', inCat: 'section', categories: 'sections', timeFrom: 'serving hours', timeTo: 'serving hours', q: 'question', a: 'answer', caption: 'caption', date: 'date', label: 'size name', layout: 'look of the menu' };
const nameOf = (x) => { if (!x || typeof x !== 'object') return ''; const n = x.title || x.name || x.label || x.q || x.caption || x.no || ''; return n.length > 40 ? `${n.slice(0, 38).trim()}…` : n; };
function value(k, v) {
  if (k === 'price') return Number(v) ? rs(v) : 'no price';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') return '';
  if (/^(https:|\/)\S+$/.test(v)) return '';
  const t = v.trim().replace(/\s+/g, ' ');
  return t ? `"${t.length > 90 ? `${t.slice(0, 88).trim()}…` : t}"` : 'empty';
}
// `find(at)` gives a box its name on the screen; the menu's own words are above.
export function clashText({ kind, at, mine, theirs }, find) {
  const names = at.filter((s) => typeof s === 'object').map((s) => nameOf(s.x)).filter(Boolean).join(', ');
  if (kind === 'back') return `${names || 'Something you changed'} was deleted there. It stays, because you changed it.`;
  if (kind === 'kept') return `${names || 'Something you deleted'} was changed there, so it is not deleted. Delete it again if you want.`;
  if (kind === 'number') return `Certificate ${theirs} was given there too, so ${names || 'yours'} is now ${mine}.`;
  const k = at.filter((s) => typeof s === 'string').pop() || '';
  const box = (find && find(at)) || WORD[k] || 'one setting';
  const what = names ? (k === 'price' ? names : `${names}, ${box}`) : box.charAt(0).toUpperCase() + box.slice(1);
  const v = value(k, theirs);
  return v ? `${what}: ${v} there, yours stays.` : `${what} was changed there too, yours stays.`;
}
export default function Clash({ list, onClose, find }) {
  if (!list || !list.length) return null;
  const lines = [...new Set(list.map((x) => clashText(x, find)))];
  return <Notice tone="warn" title="Also changed on another device" text={`${lines.slice(-4).join('\n')}${lines.length > 4 ? `\nAnd ${lines.length - 4} more. Older versions are under Backups and history.` : ''}`} action="Got it" onAction={onClose} />;
}
