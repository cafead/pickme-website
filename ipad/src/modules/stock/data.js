// What is in the cafe: supplies (milk, coffee, cups), the shopping list that comes out of them, and the menu things that are
// counted (cake slices). Counts written without internet are kept (core/outbox) and laid over the last known figures.
import { useEffect, useMemo, useRef } from 'react';
import { del, get, patch, post } from '../../core/api';
import { change, refresh, useLive } from '../../core/live';
import { put as keep, useOutbox } from '../../core/outbox';
import { useContent } from '../../core/content';
import { useSession } from '../../core/session';
import { act, toast } from '../../ui';
import { tick } from '../../core/haptic';

export const SUP = '/api/desk/supplies';
export const SETUP = '/api/desk/bill-setup';
export const MENU = '/api/desk/menu';

/* ---------- words for amounts ---------- */
export const n2 = (n) => String(Math.round(Number(n) * 100) / 100);
const MANY = { kg: 'kg', box: 'boxes', bunch: 'bunches', loaf: 'loaves' };
export const units = (unit, n = 2) => (n > 0 && n <= 1 ? unit : MANY[unit] || `${unit}s`);
export const amount = (n, unit) => `${n2(n)} ${units(unit, n)}`;
// What she types. "1,250" is a thousand, "2,5" is two and a half; empty or not a number gives null.
export const toNum = (t) => { const s = String(t === undefined || t === null ? '' : t).trim().replace(/^([1-9]\d{0,2})((?:,\d{3})+)(?=\.|$)/, (m) => m.replace(/,/g, '')).replace(',', '.'); const n = Number(s); return s && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
// Money: commas only part the thousands ("1,25,000" too).
export const toRs = (t) => toNum(String(t || '').replace(/[,\s]/g, ''));
export const counted = (i) => Number.isFinite(i.left);
export const stateOf = (i) => (!counted(i) ? 'unknown' : i.left <= 0 ? 'out' : i.low && i.left <= i.low ? 'low' : 'ok');
export const TONE = { out: 'bad', low: 'warn', ok: 'ok', unknown: 'plain' };
export const leftText = (i) => ({ unknown: 'Not counted yet', out: 'None left', low: `Running low, ${amount(i.left, i.unit)} left`, ok: `${amount(i.left, i.unit)} left` }[stateOf(i)]);
// How full its picture is. Full = the low level with a usual purchase on top (or three times the low level).
export const fullOf = (i) => Math.max((i.low || 0) + (i.buy || (i.low || 0) * 2), 0);
export const fill = (i) => (!counted(i) ? null : !i.low ? (i.left > 0 ? 1 : 0) : Math.min(1, i.left / fullOf(i)));

// Who did it: the server calls Arpana's sign-in "Owner"; to her that is "you".
export function usePerson() { const { second } = useSession(); return (name, start) => (name === 'Owner' && !second ? (start ? 'You' : 'you') : name === 'First list' || !name ? '' : name); }

/* ---------- supplies ---------- */
const setPath = (id) => `${SUP}/${id}/set`;
const over = (i, left) => ({ ...i, left, lowNow: Boolean(i.low && left <= i.low), out: left <= 0, waiting: true });
export function useSupplies(seconds = 20) {
  const live = useLive(SUP, seconds);
  const box = useOutbox();
  const mine = box.filter((r) => r.path.startsWith(SUP) && r.path.endsWith('/set'));
  const key = mine.map((r) => r.id).join();
  const had = useRef(0);
  useEffect(() => { if (mine.length < had.current) refresh(SUP); had.current = mine.length; }, [mine.length]);
  const data = useMemo(() => {
    if (!live.data || !mine.length) return live.data;
    const now = new Map(mine.map((r) => [r.path, r.body.left]));
    return { ...live.data, items: live.data.items.map((i) => (now.has(setPath(i.id)) ? over(i, now.get(setPath(i.id))) : i)) };
  }, [live.data, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...live, data, waiting: mine.length };
}
// The shopping list: everything at or under its low level and everything asked for, each thing once.
export function shopping(d) {
  if (!d) return { buy: [], ordered: [], done: [], all: [] };
  const open = d.needs.filter((n) => n.status !== 'done');
  const needOf = (id) => open.find((n) => n.itemId === id);
  const rows = d.items.filter((i) => i.lowNow || needOf(i.id)).map((i) => ({ key: i.id, item: i, need: needOf(i.id), name: i.name, where: i.where || '' }));
  open.filter((n) => !d.items.some((i) => i.id === n.itemId)).forEach((n) => rows.push({ key: n.id, need: n, name: n.text, where: '' }));
  rows.forEach((r) => { r.ordered = Boolean(r.need && r.need.status === 'ordered'); });
  const worst = (r) => (r.item ? { out: 0, low: 1 }[stateOf(r.item)] ?? 2 : 2);
  rows.sort((a, b) => worst(a) - worst(b) || (a.name < b.name ? -1 : 1));
  return { all: rows, buy: rows.filter((r) => !r.ordered), ordered: rows.filter((r) => r.ordered), done: d.needs.filter((n) => n.status === 'done').sort((a, b) => (a.doneAt < b.doneAt ? 1 : -1)) };
}
// Changes go one after another, and only the answer to the last one is shown, so quick taps never jump back.
let line = Promise.resolve(); let queued = 0;
const newest = {}; // item id: the server's time of its last change we know of
function send(run) {
  queued += 1;
  const p = line.catch(() => {}).then(run).then((r) => { if (r && r.items) r.items.forEach((x) => { newest[x.id] = x.at || ''; }); queued -= 1; if (!queued && r && r.items) change(SUP, () => r); return r; }, (e) => { queued -= 1; if (!queued) refresh(SUP); throw e; });
  line = p;
  return p;
}
// "Used" and "arrived" add up, so a second press after a lost answer would add twice (and write the cash twice). When no
// answer came, the item's own history says whether the first press was saved.
const doubt = {};
async function addUp(i, kind, body) {
  const key = `${i.id}/${kind}`; const path = `${SUP}/${i.id}`;
  const landed = async (d) => (await get(`${path}/history`)).rows.some((r) => r.kind === kind && r.qty === d.qty && r.at > d.since && /^owner/.test(r.by || ''));
  const old = doubt[key];
  if (old && Date.now() - old.tried < 1800e3 && await landed(old)) {
    delete doubt[key];
    if (old.qty === body.qty && old.paid === body.paid) return get(SUP);
    refresh(SUP); throw new Error(`The first try was saved after all: ${amount(old.qty, i.unit)}${old.paid ? ` and Rs ${old.paid}` : ''}. Look at the number before you add more.`);
  }
  const d = { ...body, tried: Date.now(), since: [newest[i.id] || '', i.at || ''].sort()[1] };
  try { const r = await post(`${path}/${kind}`, body); delete doubt[key]; return r; } catch (e) {
    if (!e.offline && !(e.status >= 500)) throw e;
    doubt[key] = d;
    if (!await landed(d).catch(() => false)) throw e;
    delete doubt[key]; return get(SUP);
  }
}
const after = (id) => (r) => { if (id) refresh(`${SUP}/${id}/history`); return r; };
export function usedOne(i, qty = 1) {
  tick();
  change(SUP, (d) => ({ ...d, items: d.items.map((x) => (x.id === i.id && counted(x) ? { ...over(x, Math.max(0, Math.round((x.left - qty) * 100) / 100)), waiting: false } : x)) }));
  return act(() => send(() => addUp(i, 'use', { qty })).then(after(i.id)));
}
export const arrived = (i, qty, paid) => act(() => send(() => addUp(i, 'arrived', { qty, ...(paid ? { paid } : {}) })).then(after(i.id)).then((r) => { if (paid) refresh('/api/desk/expenses', '/api/desk/cash', '/api/desk/duties'); return r; }), `${amount(qty, i.unit)} of ${i.name} added`);
export const saveItem = (id, body) => act(() => send(() => (id ? patch(`${SUP}/${id}`, body) : post(SUP, body))).then(after(id)), id ? 'Saved' : `${body.name} is on the list`);
export const dropItem = (i) => act(() => send(() => del(`${SUP}/${i.id}`)), `${i.name} is off the list`);
export const askFor = (body) => act(() => send(() => post(`${SUP}-need`, body)).then(after(body.itemId)), 'It is on the shopping list');
// status: ordered | open | done.  A low thing without a written need is marked by its own id (the server makes the line).
export const mark = (r, status, say) => act(() => send(() => post(`${SUP}-need/${r.need ? r.need.id : r.item.id}`, { status })).then(after(r.item && r.item.id)), say);
// A new count. Kept on the iPad when there is no internet: the store room is where the Wi-Fi ends.
export async function setCount(i, left) {
  try {
    const r = await keep(setPath(i.id), { left, at: new Date().toISOString() });
    if (r.result && r.result.items && !queued) change(SUP, () => r.result); else if (r.sent) refresh(SUP);
    after(i.id)();
    return r.sent ? 'sent' : 'kept';
  } catch (e) { toast(e.message, 'bad'); refresh(SUP); return ''; }
}

/* ---------- menu things that are counted ---------- */
const PIECES = /cake|pastr|ramen|brownie|muffin|croissant|donut|doughnut|cookie/i;
const CIG = /cigar|surya|shikhar|sikhar|khukuri|marlboro|tobacco/i;
// Which sections are counted when nothing was chosen in the set-up (the same rule as the website's Stock tab).
export const autoSections = (cats) => cats.filter((g) => PIECES.test(g.name)).map((g) => g.name);
export function useMenuStock(seconds = 20) {
  const setup = useLive(SETUP, seconds); const web = useContent();
  const box = useOutbox();
  const mine = box.filter((r) => r.path === '/api/desk/stock');
  const had = useRef(0);
  useEffect(() => { if (mine.length < had.current) refresh(SETUP); had.current = mine.length; }, [mine.length]);
  const data = useMemo(() => {
    if (!setup.data || !web.data) return null;
    const stock = { ...(setup.data.stock || {}) }; mine.forEach((r) => { stock[r.body.key] = r.body.left; });
    const on = Array.isArray(setup.data.stockGroups) ? setup.data.stockGroups : null;
    const cats = (web.data.menu || {}).categories || []; const all = [];
    const add = (it, group, prices, counter) => prices.forEach((p) => {
      const key = `${it.id}|${p.label || ''}`; const words = `${group} ${it.name}`;
      if (stock[key] !== undefined || counter || CIG.test(words) || (on ? on.includes(group) : PIECES.test(words))) all.push({ key, id: it.id, name: it.name, label: p.label || '', group, image: it.image || '', counter, left: stock[key] === undefined ? null : stock[key] });
    });
    cats.forEach((g) => (g.items || []).forEach((it) => add(it, g.name, (it.prices || []).filter((p) => Number(p.price) > 0 && !p.hidden))));
    (setup.data.items || []).forEach((it) => add(it, it.group || 'Other', [{ label: '' }], true));
    const low = Number(setup.data.lowStock);
    return { all, low, counted: all.filter((x) => x.left !== null), free: all.filter((x) => x.left === null), sections: cats.map((g) => g.name), chosen: on || autoSections(cats), soldOut: web.data.soldOut || [], soldOutOn: (web.data.features || {}).soldOut !== false, images: new Map(cats.flatMap((g) => (g.items || []).map((it) => [it.id, it.image || '']))) };
  }, [setup.data, web.data, mine.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, at: setup.at, error: setup.error || web.error, offline: setup.offline || web.offline, loading: setup.loading || web.loading, waiting: mine.length, reload: () => Promise.all([setup.reload(), web.reload()]) };
}
export const fullName = (x) => (x.label ? `${x.name} (${x.label})` : x.name);
export const menuState = (x, low) => (x.left <= 0 ? 'out' : x.left <= low ? 'low' : 'ok');
const showStock = (key, left) => change(SETUP, (s) => { const stock = { ...(s.stock || {}) }; if (left === null) delete stock[key]; else stock[key] = left; return { ...s, stock }; });
const webToo = () => refresh('/api/content');
export const setStock = (x, left, say) => { showStock(x.key, left); return act(async () => { const r = await post('/api/desk/stock', { key: x.key, left }); change(SETUP, (s) => ({ ...s, stock: r.stock })); webToo(); }, say); };
export async function keepStock(x, left) { try { const r = await keep('/api/desk/stock', { key: x.key, left }); if (r.sent) { refresh(SETUP); webToo(); } return r.sent ? 'sent' : 'kept'; } catch (e) { toast(e.message, 'bad'); return ''; } }
// Plus and minus: the taps are added up, then put on the newest count, so an order that came in meanwhile is not undone.
const steps = new Map();
export function stepStock(x, by) {
  tick();
  const s = steps.get(x.key) || { sum: 0 }; s.sum += by; clearTimeout(s.timer); steps.set(x.key, s);
  showStock(x.key, Math.max(0, x.left + by));
  s.timer = setTimeout(() => { steps.delete(x.key); act(async () => {
    const now = ((await get(SETUP)).stock || {})[x.key];
    const r = await post('/api/desk/stock', { key: x.key, left: Math.max(0, (Number.isFinite(now) ? now : 0) + s.sum) });
    if (!steps.has(x.key)) { change(SETUP, (v) => ({ ...v, stock: r.stock })); webToo(); }
  }).then((ok) => { if (!ok) refresh(SETUP); }); }, 700);
}
