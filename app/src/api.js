// Talks to the Pick Me Cafe website server. Menu, prices, events and cakes all come from the
// website admin, so the app never needs an update when the owner changes them.
// The web preview (/app-preview) is served by the website itself, so it uses whatever address it was opened from.
// The cafe's own domain (Cloudflare DNS -> Railway). If hosting moves, point the domain at the new service: no app update needed.
// Test builds only (the GitHub emulator/simulator tests) set EXPO_PUBLIC_PM_SERVER to a test server; real builds never do.
const SERVER = process.env.EXPO_PUBLIC_PM_SERVER || 'https://pickmecafe.com.np';
export const BASE = typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol)
  ? window.location.origin
  : SERVER;

export const imageUrl = (u) => {
  if (!u || typeof u !== 'string') return null;
  if (/^https?:\/\//.test(u)) return u;
  return BASE + (u.startsWith('/') ? '' : '/') + u;
};

// Version 25 of the website (23 Dec 2026): a photo in about the size it is shown. The cafe's own uploads come as small
// WebP copies, stock photos from Unsplash in that width. `px` = real screen dots.
const WIDTHS = [160, 320, 480, 640, 960, 1280, 1600];
export const photoUrl = (u, px) => {
  const full = imageUrl(u);
  if (!full || !(px > 0)) return full;
  const w = WIDTHS.find((v) => v >= px) || 1600;
  if (/\/uploads\/[a-f0-9]+\.(png|jpe?g|webp)$/.test(full) && full.startsWith(BASE)) return `${full}?w=${w}`;
  if (/^https:\/\/images\.unsplash\.com\/[^?]+\?/.test(full)) return full.replace(/([?&]w=)\d+/, `$1${w}`);
  return full;
};

// A customer account token (Authorization: Bearer). Staff and the driver use the separate Pick Me Cafe Staff app.
const T = { cust: '' };
export function setTokens(t) { if (t.cust !== undefined) T.cust = t.cust || ''; }
const authHeaders = () => (T.cust ? { Authorization: `Bearer ${T.cust}` } : {});

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      ...options,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...authHeaders(), ...(options.headers || {}) },
    });
  } catch (e) {
    const err = new Error('No internet connection. Please check it and try again.');
    err.offline = true;
    throw err;
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok) {
    const err = new Error(data.error || `Something went wrong (${res.status}). Please try again.`);
    err.status = res.status;
    if (data.code) err.code = data.code;
    throw err;
  }
  return data;
}
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body || {}) });

export const getContent = () => request('/api/content');
/* One order, one time: an order keeps its own id until it has gone through. When no answer comes (weak internet) and the
 * customer sends the same order again, the server answers with the first one instead of making a second. */
const waiting = {};
async function postOnce(path, body) {
  const print = JSON.stringify({ ...body, refPhoto: '' });
  const had = waiting[path];
  const mine = had && had.print === print ? had : { print, id: `a${Date.now().toString(36)}${Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10)).join('')}`.slice(0, 40) };
  waiting[path] = mine;
  try {
    const r = await post(path, { ...body, once: mine.id, source: 'app' });
    delete waiting[path];
    return r;
  } catch (e) {
    if (e.offline) e.message = 'No connection. Try again; it will not order twice.';
    throw e;
  }
}
export const placeOrder = (body) => postOnce('/api/orders', body);
// Fonepay checkout (9 Dec 2026): the QR with the amount, checked with Fonepay by the server.
export const fonepayAvailable = () => request('/api/pay/fonepay/available');
export const fonepayStatus = (ref, key) => request(`/api/pay/fonepay/${encodeURIComponent(ref)}?key=${encodeURIComponent(key || '')}`);
export const fonepayAgain = (ref, key) => post('/api/pay/fonepay/again', { ref, key });
export const fonepayInstead = (ref, key) => post('/api/pay/fonepay/instead', { ref, key });
export const placeBooking = (body) => postOnce('/api/bookings', body);
export const cancelOrder = (id, key) => post(`/api/orders/${encodeURIComponent(id)}/cancel`, { key });
export const orderStatus = (id, key) => request(`/api/orders/${encodeURIComponent(id)}/status?key=${encodeURIComponent(key)}`);
// 14 Dec 2026: the cashback wheel after paying. The server picks the result; the wheel only shows it.
export const spinView = (id, key) => request(`/api/orders/${encodeURIComponent(id)}/spin?key=${encodeURIComponent(key)}`);
export const spinGo = (id, key) => post(`/api/orders/${encodeURIComponent(id)}/spin`, { key });
// Santa's wheel as a discount before paying (15 Dec 2026): spin at checkout or at the cafe.
export const spinState = (device) => request(`/api/spin?device=${encodeURIComponent(device || '')}`);
export const spinNow = (device, where) => post('/api/spin', { device, where });
export const spinUsed = (id, device) => post(`/api/spin/${encodeURIComponent(id)}/used`, { device });
export const bookingStatus = (id, key) => request(`/api/bookings/${encodeURIComponent(id)}/status?key=${encodeURIComponent(key)}`);

// Customer accounts (optional), orders by phone number, points.
export const accountConfig = () => request('/api/account/config');
export const getMe = (device) => request(`/api/account/me?device=${encodeURIComponent(device || '')}`);
export const lookup = (phone, device) => post('/api/lookup', { phone, device });
export const sendCode = (to, purpose) => post('/api/account/code', { to, purpose });
export const verifyCode = (to, code, purpose) => post('/api/account/verify', { to, code, purpose });
export const register = (body) => post('/api/account/register', body);
export const signIn = (id, password) => post('/api/account/login', { id, password });
export const resetPassword = (ticket, password) => post('/api/account/reset', { ticket, password });
export const updateMe = (body) => request('/api/account/me', { method: 'PATCH', body: JSON.stringify(body) });
export const changeEmail = (ticket, device) => post('/api/account/email', { ticket, device });
export const deleteMe = () => request('/api/account/me', { method: 'DELETE' });
export const signOutCustomer = () => post('/api/account/logout');
export const googleSignIn = (credential) => post('/api/account/google', { credential });
export const appleSignIn = (body) => post('/api/account/apple', body);
export const tableCall = (table, kind) => post('/api/table-call', { table, kind });

// Notifications: the Expo address for everything; on Android also the phone's Firebase address for the rider line only.
export const registerPush = (token, device, platform, extra) => post('/api/push/register', { token, device, platform, ...(extra || {}) });

// Chat with the cafe's staff: about one order (its id and key), or before ordering (kept by this phone's id).
export const chatGet = (id, key, seen) => request(`/api/chat/${encodeURIComponent(id)}?key=${encodeURIComponent(key)}${seen ? '&seen=1' : ''}`);
export const chatSend = (id, key, text, name, phone, replyTo) => post(`/api/chat/${encodeURIComponent(id)}`, { key, text, name, phone, ...(replyTo ? { replyTo } : {}) });
// Version 2.0.1: an emoji on a message (the same one again takes it off).
export const chatReact = (id, key, msg, emoji) => post(`/api/chat/${encodeURIComponent(id)}/react`, { key, msg, emoji });
// Delivery right now: off, or every driver busy (with the minutes it would take).
// 4 Dec 2026: the closest road route from the cafe to a pin: { km, road, min, fee, out }.
export const deliveryQuote = (loc) => request(`/api/delivery/quote?lat=${loc.lat}&lng=${loc.lng}`);
export const deliveryEstimate = (loc) => request(`/api/delivery/estimate${loc ? `?lat=${loc.lat}&lng=${loc.lng}` : ''}`);

// A photo from the phone (a cake picture to copy, or a payment screenshot). Returns the stored file name.
export async function uploadPhoto(uri, mime) {
  let blob;
  try { blob = await (await fetch(uri)).blob(); } catch (e) { throw new Error('That could not be read. Please choose another.'); }
  if (blob.size > 8 * 1024 * 1024) throw new Error('That photo is too large. Please choose one under 8 MB.');
  let res;
  try { res = await fetch(`${BASE}/api/proof`, { method: 'POST', headers: { 'Content-Type': mime || blob.type || 'image/jpeg' }, body: blob }); } catch (e) { throw new Error('No internet connection. Please check it and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'It could not be sent. Please try again.');
  return data.file;
}

/* ---------- version 16 ---------- */
// Refer friends: my code, friends I referred, who referred me; a code typed after sign-up (until the first order).
export const referral = () => request('/api/account/referral');
export const useReferral = (code) => post('/api/account/referral', { code });
// "Offers and news" notifications (only with the customer's yes), and what a tap on one did.
export const pushPrefs = (device, offers, updates) => post('/api/push/prefs', { device, ...(offers !== undefined && offers !== null ? { offers } : {}), ...(updates !== undefined ? { updates } : {}) });
// Next build (7 Dec 2026): sign in with a code (SMS to the account's phone, or email); confirm the account's phone.
export const codeLogin = (ticket, extra) => post('/api/account/code-login', { ticket, ...(extra || {}) });
export const offerOpened = (id, device) => post(`/api/offers/${encodeURIComponent(id)}/open`, { device });
export const reviewTapped = (id, device) => post('/api/review-ask/tap', { id, device });
// The newest full app (Android APK on GitHub, with its runtime label) for "Check for updates".
export const appVersion = () => request('/api/app/version');
// Profile photo: a small JPEG made on the phone.
export async function uploadProfilePhoto(uri) {
  let blob;
  try { blob = await (await fetch(uri)).blob(); } catch (e) { throw new Error('That could not be read. Please choose another.'); }
  let res;
  try { res = await fetch(`${BASE}/api/account/photo`, { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg', ...authHeaders() }, body: blob }); } catch (e) { throw new Error('No internet connection. Please check it and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'The photo could not be saved. Please try again.');
  return data.photo;
}
export const removeProfilePhoto = () => request('/api/account/photo', { method: 'DELETE' });
// Version 2.0: a photo in the chat (a cake style the customer wants). The cafe deletes chat photos after 5 days.
export async function chatPhoto(id, key, uri, name, phone) {
  let blob;
  try { blob = await (await fetch(uri)).blob(); } catch (e) { throw new Error('That could not be read. Please choose another.'); }
  const q = `key=${encodeURIComponent(key)}&name=${encodeURIComponent(name || '')}&phone=${encodeURIComponent(phone || '')}`;
  let res;
  try { res = await fetch(`${BASE}/api/chat/${encodeURIComponent(id)}/photo?${q}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob }); } catch (e) { throw new Error('No internet connection. Please check it and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'It could not be sent. Please try again.');
  return data;
}

// Next build (owner, 5 Dec 2026: chats like WhatsApp): a message is { text, photos, loc, cid, replyTo } (the phone's
// own id `cid` keeps a message sent twice once); edit / delete (for me, for everyone) / pin; photos go up first.
export const chatPost = (id, key, body) => post(`/api/chat/${encodeURIComponent(id)}`, { key, ...body });
export const chatAct = (id, key, msg, act, body) => post(`/api/chat/${encodeURIComponent(id)}/${encodeURIComponent(msg)}/${act}`, { key, ...(body || {}) });
export const linkPreview = (u) => request(`/api/link-preview?u=${encodeURIComponent(u)}`);
export async function chatMedia(id, key, f) {
  let blob;
  try { blob = await (await fetch(f.uri)).blob(); } catch (e) { throw new Error('That could not be read. Please choose another.'); }
  let res;
  try { res = await fetch(`${BASE}/api/chat/${encodeURIComponent(id)}/media?key=${encodeURIComponent(key)}&name=${encodeURIComponent(f.name || 'photo.jpg')}`, { method: 'POST', headers: { 'Content-Type': f.mime || 'image/jpeg' }, body: blob }); } catch (e) { const err = new Error('No internet connection. Please check it and try again.'); err.offline = true; throw err; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(data.error || 'It could not be sent. Please try again.'); err.status = res.status; throw err; }
  return data;
}
