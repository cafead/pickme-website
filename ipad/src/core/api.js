// Talks to the Pick Me website server with the iPad's own sign-in (server/ipad.js). In a browser (for checking on a computer)
// it uses the page's own address; a test build uses EXPO_PUBLIC_PM_SERVER.
import Constants from 'expo-constants';

const TEST = process.env.EXPO_PUBLIC_PM_SERVER || '';
export let BASE = typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol) ? window.location.origin : (TEST || 'https://pickmecafe.com.np');
// Apple's reviewer signs in with the ID "review" and gets a cafe with made-up data (tools/review-cafe.sh) at the address in
// app.config.js, extra.reviewServer. Empty = there is no such cafe, and "review" is an ID like any other.
export const HOME = BASE;
export const REVIEW = ((Constants.expoConfig && Constants.expoConfig.extra) || {}).reviewServer || '';
export const isReview = (id) => Boolean(REVIEW) && String(id || '').trim().toLowerCase() === 'review';
export const goTo = (review) => { BASE = review && REVIEW ? REVIEW.replace(/\/+$/, '') : HOME; }; // everyone who uses BASE follows
let token = '';
let onOut = () => {};
export const setToken = (t) => { token = t || ''; };
export const getToken = () => token;
export const whenSignedOut = (fn) => { onOut = fn; };
export const imageUrl = (u, w) => (!u ? '' : /^(https?:|data:|file:|blob:)/.test(u) ? u : `${BASE}${u.startsWith('/') ? '' : '/'}${u}${w && /^\/uploads\//.test(u) ? `${u.includes('?') ? '&' : '?'}w=${w}` : ''}`);
export const authHeader = () => (token ? { 'X-PM-Auth': token } : {});

// One press, one time (server/once.js): a change that got no answer keeps its id for ten minutes, so pressing the same thing
// again gives the first answer instead of doing it twice. Works for every POST of every part, with nothing to do there.
const unsure = new Map(); // address + words -> { id, at }
// Paths where every press writes a new thing (money, bills, orders): there a lost answer keeps its id whatever else is sent.
const WRITES = /\/(expenses|deposits|handovers|bills|costs|phone|open|close|out|pay|settle|save|arrived|received|points|amount|wages|bookings|messages)$/;
const newOnce = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;
function onceFor(path, body) {
  const key = `${path}\n${JSON.stringify(body)}`;
  const have = unsure.get(key);
  return { key, id: have && Date.now() - have.at < 10 * 60e3 ? have.id : newOnce() };
}

export async function request(path, { method = 'GET', body, raw, type, timeout = 20000 } = {}) {
  const stop = new AbortController();
  let late = false;
  const t = setTimeout(() => { late = true; stop.abort(); }, timeout);
  let res; let text;
  const used = token;
  const once = method === 'POST' && !raw && path !== '/api/admin/ipad/notes' ? onceFor(path, body) : null; // the notes tell what they are themselves
  try {
    res = await fetch(BASE + path, {
      method, signal: stop.signal,
      headers: { Accept: 'application/json', ...(raw ? { 'Content-Type': type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(once ? { 'X-PM-Once': once.id } : {}), ...authHeader() },
      ...(raw ? { body: raw } : body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    text = await res.text(); // inside the time limit: an answer that stops half-way must not wait for ever
  } catch (e) {
    // A change that got no answer may still have been made: say so, so that it is not made twice.
    const open = method !== 'GET' && (late || res);
    if (once) unsure.set(once.key, { id: once.id, at: Date.now() });
    const err = new Error(open ? (once ? 'No answer from the cafe yet. Press the same button again; it will not be done twice.' : 'No answer from the cafe yet. Look whether it changed before you do it again.') : once ? 'No internet connection. Press the same button again when it is back; it will not be done twice.' : 'No internet connection. Check it and try again.');
    err.offline = true; err.unsure = Boolean(open); throw err;
  } finally { clearTimeout(t); }
  if (once) unsure.delete(once.key);
  // A setting put another way meanwhile: the older press is over, so pressing it again is a new wish.
  if (once && res.ok && !WRITES.test(path)) for (const k of unsure.keys()) if (k.startsWith(`${path}\n`)) unsure.delete(k);
  let data = null;
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { text }; }
  if (!res.ok) {
    // Only the answer to the sign-in in use now counts: an old answer must not sign a new sign-in out.
    if (res.status === 401 && used && used === token && path !== '/api/ipad/login' && !/password is not right/.test((data && data.error) || '')) onOut();
    const err = new Error((data && data.error) || `The cafe's server could not do that (${res.status}). Try again.`);
    err.status = res.status; err.code = data && data.code; err.data = data; throw err;
  }
  return data;
}
export const get = (p) => request(p);
export const post = (p, body = {}) => request(p, { method: 'POST', body });
export const put = (p, body = {}) => request(p, { method: 'PUT', body });
export const patch = (p, body = {}) => request(p, { method: 'PATCH', body });
export const del = (p) => request(p, { method: 'DELETE' });
export const upload = (p, raw, type) => request(p, { method: 'POST', raw, type, timeout: 120000 });
