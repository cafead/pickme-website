// The Colour cards look: which photos have a cut-out, and each card's colour and big word. The tables are read from the website's
// own file (public/js/menu-pop.js), so this preview changes with it and nothing is copied here.
import { useMemo } from 'react';
import { useLive } from '../../core/live';

const FILE = '/js/menu-pop.js';
const squash = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const PLAIN = { round: ['cocoa'], tone: { cocoa: ['#3A2017', '#6C3C28'] }, flavour: [], cuts: {}, names: {}, stock: {} };

function read(text) {
  const part = (from, end) => { const a = text.indexOf(from); return a < 0 ? '' : text.slice(a + from.length, text.indexOf(end, a)); };
  const all = (s, re, fn) => { const o = {}; for (const m of s.matchAll(re)) o[m[1]] = fn(m); return o; };
  const p = {
    cuts: all(part('const CUTS = {', '};'), /'([\w-]+)':\s*\[(\d+),\s*(\d+)\]/g, (m) => [Number(m[2]), Number(m[3])]),
    names: all(part('const NAMES = {', '};'), /'?(\w+)'?:\s*'([\w-]+)'/g, (m) => m[2]),
    stock: all(part('const STOCK = {', '};'), /'([\w-]+)':\s*'([\w-]+)'/g, (m) => m[2]),
    tone: all(part('const TONE = {', '};'), /(\w+):\s*\['(#\w+)',\s*'(#\w+)'\]/g, (m) => [m[2], m[3]]),
    round: [...part('const ROUND = [', '];').matchAll(/'(\w+)'/g)].map((m) => m[1]),
    flavour: [...part('const FLAVOUR = [', '\n  ];').matchAll(/\[\/(.+?)\/,\s*'(\w+)'\]/g)].map((m) => [new RegExp(m[1]), m[2]]),
    small: [...part('const SMALL = new Set([', ']);').matchAll(/'(\w+)'/g)].map((m) => m[1]),
  };
  return p.round.length && p.round.every((k) => p.tone[k]) ? p : PLAIN;
}
export function usePop(on) {
  const file = useLive(on ? FILE : null, 0);
  return useMemo(() => (file.data && file.data.text ? read(file.data.text) : PLAIN), [file.data]);
}
export function cutOf(p, x) {
  const f = x && x.image ? p.names[squash(x.name)] : ''; const d = f && p.cuts[f];
  if (!d || (p.stock[f] && !String(x.image).includes(p.stock[f]))) return null;
  return { src: `/img/cutouts/${f}.webp`, w: d[0], h: d[1], own: !p.stock[f] };
}
export function toneOf(p, x, n) {
  const hit = (p.flavour.find(([re]) => re.test(String(x.name || '').toLowerCase())) || [])[1];
  return p.tone[hit] || p.tone[p.round[n % p.round.length]];
}
export function wordOf(p, name) {
  const all = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean);
  const good = all.filter((w) => !(p.small || []).includes(w.toLowerCase()) && w.length > 2);
  return (good.length ? good : all).reduce((a, b) => (b.length > a.length ? b : a), '').toUpperCase();
}
