// The customers' own line to the cafe's server. It never carries the owner's sign-in (core/api.js), and a customer who is
// signed out here never signs the owner out. While "Looking" is on, nothing that changes anything leaves the iPad.
import { BASE } from '../../core/api';
import { newId } from '../../core/format';

let customer = '';
let real = false;
export const setCustomer = (t) => { customer = t || ''; };
export const setReal = (v) => { real = v; };

export async function ask(path, { method = 'GET', body, raw, type, always, timeout = 20000 } = {}) {
  if (method !== 'GET' && !real && !always) { const e = new Error('You are looking only, so nothing was sent. Choose "Order for real" at the top to send it.'); e.looking = true; throw e; }
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), timeout);
  let res;
  try {
    res = await fetch(BASE + path, {
      method, signal: stop.signal, credentials: 'omit', cache: 'no-store',
      headers: { Accept: 'application/json', ...(raw ? { 'Content-Type': type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(customer ? { Authorization: `Bearer ${customer}` } : {}) },
      ...(raw ? { body: raw } : body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) { const err = new Error('No internet connection. Check it and try again.'); err.offline = true; throw err; } finally { clearTimeout(t); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || `The cafe's server could not do that (${res.status}). Try again.`); err.status = res.status; err.code = data.code; throw err; }
  return data;
}
const send = (method) => (path, body = {}, more) => ask(path, { method, body, ...more });
export const post = send('POST');
export const patch = send('PATCH');
export const del = (path, more) => ask(path, { method: 'DELETE', ...more });
export const upload = (path, raw, type) => ask(path, { method: 'POST', raw, type, timeout: 120000 });

// The same order sent again after a lost answer keeps its number, so the cafe never gets it twice.
const waiting = {};
export async function postOnce(path, body) {
  const print = JSON.stringify(body);
  const mine = waiting[path] && waiting[path].print === print ? waiting[path] : { print, id: newId('a').slice(0, 40) };
  waiting[path] = mine;
  try { const r = await post(path, { ...body, once: mine.id, source: 'app' }); delete waiting[path]; return r; } catch (e) { if (e.offline) e.message = 'No internet connection. Send it again; it will not order twice.'; throw e; }
}
