// Talks to the Pick Me Cafe website server. The logins are the website's own (Admin > Security), so nothing is
// kept twice: a staff member, the driver and the owner sign in here exactly as on the website.
// (In a browser, for testing on a computer, it uses the address the page came from.)
// A test build (the Android emulator tests on GitHub, .github/workflows/staff-test.yml) is pointed at a test server with
// EXPO_PUBLIC_PM_SERVER at build time; every real build has no such value and uses the cafe's website.
const TEST_SERVER = process.env.EXPO_PUBLIC_PM_SERVER || '';
export const BASE = typeof window !== 'undefined' && window.location && /^https?:$/.test(window.location.protocol) ? window.location.origin : (TEST_SERVER || 'https://pickmecafe.com.np');
// Addresses a web view may open inside the app (plain http only in a test build).
export const ORIGINS = /^http:\/\//.test(BASE) ? ['http://*', 'https://*'] : ['https://*'];
let token = '';
export const setToken = (t) => { token = t || ''; };
export const getToken = () => token;
export const imageUrl = (u) => (!u ? null : /^https?:\/\//.test(u) ? u : BASE + (u.startsWith('/') ? '' : '/') + u);

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(BASE + path, { ...options, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { 'X-PM-Auth': token } : {}), ...(options.headers || {}) } });
  } catch (e) { const err = new Error('No internet connection. Please check it and try again.'); err.offline = true; throw err; }
  let data = {};
  try { data = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok) { const err = new Error(data.error || `Something went wrong (${res.status}). Please try again.`); err.status = res.status; err.data = data; throw err; }
  return data;
}
const get = (p) => request(p);
const post = (p, body) => request(p, { method: 'POST', body: JSON.stringify(body || {}) });
const patch = (p, body) => request(p, { method: 'PATCH', body: JSON.stringify(body || {}) });
const id = encodeURIComponent;

export const login = (username, password) => post('/api/auth/login', { username: username || undefined, password, remember: true, app: true });
export const me = () => get('/api/auth/me');
export const content = () => get('/api/content');

// counter
export const orders = () => get('/api/desk/orders');
export const orderLink = (id) => get(`/api/desk/orders/${encodeURIComponent(id)}/link`); // 2.0.1: tracking link
export const bookings = () => get('/api/desk/bookings');
export const calls = () => get('/api/desk/calls');
export const drivers = () => get('/api/desk/drivers');
export const rides = () => get('/api/desk/rides');
export const accept = (o, readyMin) => post(`/api/desk/orders/${id(o)}/accept`, { readyMin });
export const newTime = (o, readyMin) => post(`/api/desk/orders/${id(o)}/time`, { readyMin });
export const patchOrder = (o, body) => patch(`/api/desk/orders/${id(o)}`, body);
export const patchBooking = (b, body) => patch(`/api/desk/bookings/${id(b)}`, body);
export const callDone = (c) => post(`/api/desk/calls/${id(c)}/done`);
export const approvePoints = (o, approve) => post(`/api/desk/orders/${id(o)}/points`, { approve });
export const giveToDriver = (o, driverId) => post(`/api/desk/orders/${id(o)}/driver`, { driverId });
export const cashReceived = (o) => post(`/api/desk/orders/${id(o)}/cash-received`);
// Version 17 (staff app 1.8): rider status, the rider's answer taken on the phone, door QR check, refunds.
export const riderStatus = () => get('/api/desk/rider-status');
export const riderPhone = (o, riderMin, readyMin) => post(`/api/desk/orders/${id(o)}/rider-phone`, { riderMin, readyMin });
export const qrSeen = (o) => post(`/api/desk/orders/${id(o)}/qr-seen`);
// `way`: cash | online (how the money went back), so the drawer's count is right.
export const refundDone = (o, how, way) => post(`/api/desk/orders/${id(o)}/refund`, { how, ...(way ? { way } : {}) });
export const driverCash = () => get('/api/desk/driver-cash');
export const driverRecord = (from, to) => get(`/api/desk/driver-record?from=${from || ''}&to=${to || ''}`);
export const billsSummary = (from, to) => get(`/api/desk/bills-summary?from=${from}&to=${to}`);
// Version 18 (staff app 1.11): today's bills with their kind, what still has to be done today, the bell's list.
export const bills = (date) => get(`/api/desk/bills${date ? `?date=${date}` : ''}`);
export const duties = () => get('/api/desk/duties');
export const notices = () => get('/api/desk/notices');
export const noticesSeen = () => post('/api/desk/notices/seen');

export const tabs = () => get('/api/desk/tabs');
export const billSetup = () => get('/api/desk/bill-setup');
export const dropTab = (t, reason) => request(`/api/desk/tabs/${id(t)}?reason=${encodeURIComponent(reason || '')}`, { method: 'DELETE' });
export const cancelOrder = (o, reason, note) => post(`/api/desk/orders/${id(o)}/cancel`, { reason, note });
export const summaryText = async (day) => { const r = await fetch(`${BASE}/api/desk/summary.txt${day ? `?day=${day}` : ''}`, { headers: { 'X-PM-Auth': token } }); return r.text(); };
export const approvals = () => get('/api/desk/approvals');
export const approve = (a, ok) => post(`/api/admin/approvals/${id(a)}`, { ok });
// Version 1.14: the owner has the cash staff handed over (amount only when it is different from what was entered).
export const handReceived = (h, amount) => post(`/api/admin/handovers/${id(h)}/received`, amount == null ? {} : { amount });
export const driverBack = () => post('/api/driver/back');
// A profile photo from the phone.
export async function uploadPhoto(uri, mime) {
  const blob = await (await fetch(uri)).blob();
  const r = await fetch(`${BASE}/api/desk/me/photo`, { method: 'POST', headers: { 'Content-Type': mime || blob.type || 'image/jpeg', 'X-PM-Auth': token }, body: blob });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'The photo could not be sent. Please try again.');
  return data.photo;
}

// the team's own chat (1.13)
export const teamChat = () => get('/api/team/chat');
export const teamSend = (text, replyTo) => post('/api/team/chat', { text, ...(replyTo ? { replyTo } : {}) });
export const teamSeen = () => post('/api/team/chat/seen');
// Version 2.0.1: emoji reactions, and the owner's private chats (the owner with each staff member; staff only with the owner).
export const teamReact = (msg, emoji) => post(`/api/team/chat/${encodeURIComponent(msg)}/react`, { emoji });
export const dm = (who) => get(`/api/team/dm/${encodeURIComponent(who)}`);
export const dmSend = (who, text, replyTo) => post(`/api/team/dm/${encodeURIComponent(who)}`, { text, ...(replyTo ? { replyTo } : {}) });
export const dmSeen = (who) => post(`/api/team/dm/${encodeURIComponent(who)}/seen`);
export const dmReact = (who, msg, emoji) => post(`/api/team/dm/${encodeURIComponent(who)}/${encodeURIComponent(msg)}/react`, { emoji });

// chat
export const chats = () => get('/api/desk/chats');
export const chat = (t) => get(`/api/desk/chats/${id(t)}`);
export const chatSend = (t, text, replyTo) => post(`/api/desk/chats/${id(t)}`, { text, ...(replyTo ? { replyTo } : {}) });
export const chatReact = (t, msg, emoji) => post(`/api/desk/chats/${id(t)}/${id(msg)}/react`, { emoji }); // 2.0.1
// Next build (owner, 5 Dec 2026: chats like WhatsApp): a message is an object { text, photos, file, voice, loc, cid,
// replyTo }; edit / delete / pin / info; files go up first (raw body) and are sent as links; typing, mute, forward.
export const teamPost = (body) => post('/api/team/chat', body);
export const dmPost = (who, body) => post(`/api/team/dm/${id(who)}`, body);
export const chatPost = (t, body) => post(`/api/desk/chats/${id(t)}`, body);
export const teamAct = (msg, act, body) => post(`/api/team/chat/${id(msg)}/${act}`, body || {});
export const dmAct = (who, msg, act, body) => post(`/api/team/dm/${id(who)}/${id(msg)}/${act}`, body || {});
export const chatAct = (t, msg, act, body) => post(`/api/desk/chats/${id(t)}/${id(msg)}/${act}`, body || {});
export const teamTyping = (room, on) => post('/api/team/typing', { room, on: on !== false });
export const teamMute = (room, on) => post('/api/team/mute', { room, on });
export const chatMute = (t, on) => post(`/api/desk/chats/${id(t)}/mute`, { on });
export const places = () => get('/api/team/places');
export const forward = (from, msg, to) => post('/api/team/forward', { from, msg, to });
export const linkPreview = (u) => get(`/api/link-preview?u=${encodeURIComponent(u)}`);
// A file for a chat: the team's chats ('team') or a customer's chat ('cust'). `f` = { uri, name, mime }.
export async function uploadMedia(where, f) {
  let blob;
  try { blob = await (await fetch(f.uri)).blob(); } catch (e) { throw new Error('That file could not be read on this phone.'); }
  let r;
  try { r = await fetch(`${BASE}${where === 'cust' ? '/api/desk/chat-media' : '/api/team/media'}?name=${encodeURIComponent(f.name || '')}`, { method: 'POST', headers: { 'Content-Type': f.mime || blob.type || 'application/octet-stream', 'X-PM-Auth': token }, body: blob }); } catch (e) { const err = new Error('No internet connection. Please check it and try again.'); err.offline = true; throw err; }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(data.error || 'The file could not be sent. Please try again.'); err.status = r.status; throw err; }
  return data;
}

// driver
export const driverOrders = () => get('/api/driver/orders');
export const driverState = () => get('/api/driver/state');
export const driverLeave = (on, driverId) => post('/api/driver/leave', { on, driverId });
export const driverEta = (o, minutes) => post(`/api/driver/orders/${id(o)}/eta`, { minutes });
export const driverStep = (o, step, method, fonepayRef) => post(`/api/driver/orders/${id(o)}/step`, { step, method, ...(fonepayRef ? { fonepayRef } : {}) });
// 9 Dec 2026: a Fonepay QR made for this delivery's amount; the server checks the payment with Fonepay.
export const driverFonepay = (o) => post(`/api/driver/orders/${id(o)}/fonepay`, {});
export const fonepayStatus = (ref) => get(`/api/pay/fonepay/${encodeURIComponent(ref)}`);
export const fonepayCancel = (ref) => post(`/api/desk/fonepay/${encodeURIComponent(ref)}/cancel`, {});
// Next build (5 Dec 2026): the delivery flow.
export const driverArrived = (o) => post(`/api/driver/orders/${id(o)}/arrived`);
export const locationOff = (why) => post('/api/driver/location-off', { why });
export const startRide = (o) => post(`/api/desk/orders/${id(o)}/start-ride`);
export const cashReceivedAll = (driverId, ids) => post('/api/desk/driver-cash/received', { driverId, ids });
export const driverPay = () => get('/api/driver/pay');
export const collect = (o, method) => post(`/api/driver/orders/${id(o)}/collect`, { method });
export const unreachable = (o, reached) => post(`/api/driver/orders/${id(o)}/unreachable`, { reached: Boolean(reached) });
export const giveBack = (o) => post(`/api/driver/orders/${id(o)}/return`);
export const driverStop = () => post('/api/driver/stop');
export async function sendDriverLocation(tok, p) {
  await fetch(`${BASE}/api/driver/location`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PM-Auth': tok }, body: JSON.stringify({ lat: p.latitude, lng: p.longitude, acc: p.accuracy, heading: p.heading, speed: p.speed }) });
}

// push and the app's own version
export const registerPush = (t, build, off, ios, tone, loud, extra) => post('/api/push/register', { token: t, ...(ios ? {} : { type: 'fcm' }), app: 'team', build, platform: ios ? 'ios' : 'android', off: Boolean(off), ...(tone ? { tone, loud: Boolean(loud) } : {}), ...(extra || {}) });
// Version 2.0: is this phone's "Working at the cafe" on? (the server switches it off at closing time, the cafe phone on at opening)
export const pushState = (t) => get(`/api/push/state?token=${encodeURIComponent(t)}`);
export const closeChat = (id, open) => post(`/api/desk/chats/${encodeURIComponent(id)}/close`, open ? { open: true } : {});
export const pastChats = () => get('/api/desk/chats?past=1');
export const reportProblem = (body) => post('/api/desk/problem', body);
export const pushWorking = (t, on) => post('/api/push/working', { token: t, on: Boolean(on) });
export const pushUnregister = (t) => post('/api/push/unregister', { token: t });
// The newest version this login is offered. The phone also says which phone it is (version 1.15), so the owner can
// see who uses which version on which phone.
export const version = (phone) => post('/api/team/version/check', phone);
export const changePassword = (current, next) => post('/api/desk/me/password', { current, next });

// Build of 9 Dec 2026
export const comingUp = () => get('/api/team/coming-up'); // bookings, later orders, cake pre-orders by day
export const teamNow = () => get('/api/admin/team-now'); // owner: who is online now
export const greeting = () => get('/api/admin/greeting'); // Arpana's line, once a day in total (phone or website)
export const greetingSeen = () => post('/api/admin/greeting/seen', {});
export const supplies = () => get('/api/desk/supplies'); // for the owner's Shopping list tile number
