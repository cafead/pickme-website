// A printed page may load nothing from outside while iPadOS makes it: fonts, logo, signature and stamp must be inside it.
// So each file is fetched once from the cafe's server and turned into a data address. Public files (fonts, logo) are also
// kept on the iPad, so paper can be printed without internet; the signature and stamp stay in memory only.
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authHeader, get, imageUrl } from '../../../core/api';

const KEEP = 'paper:file:';
const seen = new Map();
const isPublic = (path) => /^\/(fonts|img|css|vendor)\//.test(path);

const read = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('This picture could not be read. Try again.')); r.readAsDataURL(blob); });
// One file as a data address, not kept in memory (a scan can be 20 MB).
export async function fileUrl(path) {
  let res;
  try { res = await fetch(imageUrl(path), { headers: path.startsWith('/') ? authHeader() : {} }); } catch (e) { const err = new Error('No internet connection. Check it and try again.'); err.offline = true; throw err; }
  if (!res.ok) throw new Error(`A file for this page is missing on the cafe's server (${res.status}).`);
  return read(await res.blob());
}
function once(path, run) {
  if (!seen.has(path)) {
    const p = (async () => {
      try { const v = await run(); if (isPublic(path)) AsyncStorage.setItem(KEEP + path, v).catch(() => {}); return v; } catch (e) {
        const old = isPublic(path) ? await AsyncStorage.getItem(KEEP + path).catch(() => null) : null;
        if (old) return old;
        throw e;
      }
    })();
    seen.set(path, p);
    p.catch(() => seen.delete(path));
  }
  return seen.get(path);
}
export const dataUrl = (path) => (/^data:/.test(path) ? Promise.resolve(path) : once(path, () => fileUrl(path)));
export const textOf = (path) => once(path, async () => { const r = await get(path); return r.text || ''; });

// The @font-face rules a page needs, with the font files inside. want: [{ font, weight, italic }]
export async function fontCss(want) {
  const css = await textOf('/css/print-fonts.css');
  const faces = (css.match(/@font-face\s*{[^}]*}/g) || []).map((rule) => {
    const v = (k) => ((rule.match(new RegExp(`${k}:\\s*([^;]+);`)) || [])[1] || '').trim();
    const [lo, hi] = v('font-weight').split(/\s+/).map(Number);
    return { rule, font: v('font-family').replace(/'/g, ''), italic: v('font-style') === 'italic', lo, hi: hi || lo, file: (rule.match(/url\('([^']+)'\)/) || [])[1] };
  });
  const use = new Set();
  for (const w of want) {
    const mine = faces.filter((f) => f.font === w.font);
    const style = mine.filter((f) => f.italic === Boolean(w.italic));
    const near = (f) => (w.weight < f.lo ? f.lo - w.weight : w.weight > f.hi ? w.weight - f.hi : 0);
    const best = (style.length ? style : mine).slice().sort((a, b) => near(a) - near(b))[0];
    if (best) use.add(best);
  }
  const out = await Promise.all([...use].map(async (f) => f.rule.replace(f.file, await dataUrl(f.file))));
  return out.join('\n');
}

// const { data, error } = useFile(() => dataUrl(path), path);   the answer of an async job, asked again when `key` changes
export function useFile(run, key) {
  const [s, setS] = useState({ key: null, data: null, error: '' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    if (key) run().then((data) => on && setS({ key, data, error: '' }), (e) => on && setS((o) => ({ key, data: o.data, error: e.message })));
    return () => { on = false; };
  }, [key, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: key ? s.data : null, fresh: s.key === key, error: s.key === key ? s.error : '', again: () => setN((x) => x + 1) };
}
