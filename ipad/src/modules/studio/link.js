// The line to the drawing page (Engine.js shows it; ipad/scripts/studio-bridge.js answers it). What the page tells is kept
// here, so every panel shows the same and only what changed is drawn again.
import { useSyncExternalStore } from 'react';

const START = { ready: false, fault: '', lists: null, state: null, props: { title: '', what: 'page', key: '', nodes: [] }, panel: { tab: 'none', nodes: [] }, time: { t: 0, playing: false }, making: null, asking: null, tab: { id: 'none', at: 0 }, thumbs: {} };
let now = START;
const subs = new Set(), pics = new Map(), waiting = new Map(), hears = new Map(), early = [];
let send = null, n = 0;

const watch = (f) => { subs.add(f); return () => subs.delete(f); };
const tellAll = () => subs.forEach((f) => f());
export const useLink = (key) => useSyncExternalStore(watch, () => now[key], () => now[key]);
export const peek = (key) => now[key];
export function put(key, value) { now = { ...now, [key]: value }; tellAll(); }
// A small drawn picture by its name (#pic…); a name that starts otherwise is an address already.
export const usePicture = (key) => useSyncExternalStore(watch, () => (key && key[0] === '#' ? pics.get(key) : key), () => key);

// call('undo') runs a function of the page and gives its answer, or throws with the page's own sentence.
export function call(name, ...args) {
  if (!now.ready && name !== 'init') return new Promise((ok, no) => { early.push([name, args, ok, no]); });
  return new Promise((ok, no) => { n += 1; waiting.set(n, [ok, no]); send({ id: n, name, args }); });
}
// For a tap that needs no answer: a fault is only told, never thrown.
export const tap = (name, ...args) => call(name, ...args).catch((e) => hear('flash', { text: e.message, bad: true }));
export const answer = (id, value) => send && send({ answer: id, value });
export const on = (type, f) => { hears.set(type, f); };
function hear(type, data, ask) { const f = hears.get(type); if (f) f(data, ask); }

// The page has been drawn anew (first time, or after iPadOS closed it): what was asked before gets no answer any more.
export function attach(post) {
  send = post;
  waiting.forEach(([, no]) => no(new Error('The studio had to start again. Please try once more.')));
  waiting.clear(); pics.clear();
  now = { ...START, thumbs: now.thumbs }; tellAll();
}
export function open(lists) { put('lists', lists || now.lists); put('ready', true); early.splice(0).forEach(([name, args, ok, no]) => call(name, ...args).then(ok, no)); }
export function receive(m) {
  if (m.type === 'done') { const w = waiting.get(m.id); waiting.delete(m.id); if (w) { if (m.error) w[1](new Error(m.error)); else w[0](m.value); } return; }
  if (m.type === 'pic') { pics.set(m.data.key, m.data.url); if (pics.size > 500) pics.delete(pics.keys().next().value); tellAll(); return; }
  if (m.type === 'thumb') { put('thumbs', { ...now.thumbs, [m.data.id]: m.data }); return; }
  if (['state', 'props', 'panel', 'time', 'making'].includes(m.type)) { put(m.type, m.data); return; }
  if (m.type === 'tab') { put('tab', { id: m.data.id, at: Date.now() }); return; }
  hear(m.type, m.data, m.ask);
}
