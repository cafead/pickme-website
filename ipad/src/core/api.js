// Talks to the Pick Me website server with the iPad's own sign-in (server/ipad.js). In a browser (for checking on a computer)
// it uses the page's own address; a test build uses EXPO_PUBLIC_PM_SERVER.
const TEST = process.env.EXPO_PUBLIC_PM_SERVER || '';
export const BASE = typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol) ? window.location.origin : (TEST || 'https://pickmecafe.com.np');
let token = '';
let onOut = () => {};
export const setToken = (t) => { token = t || ''; };
export const getToken = () => token;
export const whenSignedOut = (fn) => { onOut = fn; };
export const imageUrl = (u, w) => (!u ? '' : /^(https?:|data:|file:|blob:)/.test(u) ? u : `${BASE}${u.startsWith('/') ? '' : '/'}${u}${w && /^\/uploads\//.test(u) ? `?w=${w}` : ''}`);
export const authHeader = () => (token ? { 'X-PM-Auth': token } : {});

export async function request(path, { method = 'GET', body, raw, type, timeout = 20000 } = {}) {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), timeout);
  let res;
  const used = token;
  try {
    res = await fetch(BASE + path, {
      method, signal: stop.signal,
      headers: { Accept: 'application/json', ...(raw ? { 'Content-Type': type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...authHeader() },
      ...(raw ? { body: raw } : body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) {
    const err = new Error('No internet connection. Check it and try again.'); err.offline = true; throw err;
  } finally { clearTimeout(t); }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { text }; }
  if (!res.ok) {
    // Only the answer to the sign-in in use now counts: an old answer must not sign a new sign-in out.
    if (res.status === 401 && used && used === token && path !== '/api/ipad/login') onOut();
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
