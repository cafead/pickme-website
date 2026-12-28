'use strict';
/*
 * Version 11: customer accounts (optional), loyalty points, table calls, "sold out today",
 * sales summary, birthday points and automatic daily backups.
 *
 * Nobody needs an account to order. A phone number alone shows the orders placed with it from the same
 * phone or browser (each browser keeps a random device id). An account (email or phone, verified with a
 * code, plus a password) shows every order on any device. Spending points needs a signed-in account whose
 * phone is confirmed, otherwise staff approve it at the counter.
 *
 * Points are a ledger (points.json): every add, spend, refund, birthday gift and correction is one line
 * with the order, amount, who did it and when. The balance is worked out from the ledger: older points are
 * spent first, and each earned lot expires after loyalty.expiryMonths.
 */
const fs = require('fs');
const PAID = require('./paid');
const path = require('path');
const crypto = require('crypto');

module.exports = function customers(x) {
  const { app, Store, json, str, bad, limit, content, orders, bookings, reviews, messages, audit, desk, admin, who, sign, makeHash, checkHash, NP_OFFSET, DATA_DIR, notify, AdmZip } = x;

  const people = new Store('customers.json', []);
  let G = null; // version 16: the referral / offers module (grow.js), set once it exists
  let SP = null; // 14 Dec 2026: the cashback wheel (spin.js)
  const points = new Store('points.json', []);
  const calls = new Store('calls.json', []);
  const soldout = new Store('soldout.json', { date: '', ids: [] });
  const AUTO = path.join(DATA_DIR, 'auto-backups');
  fs.mkdirSync(AUTO, { recursive: true });

  const nepalDate = () => new Date(Date.now() + NP_OFFSET).toISOString().slice(0, 10);
  const feature = (k) => ((content.get().features || {})[k]) !== false;
  const L = () => Object.assign({ percent: 5, rupeesPerPoint: 1, minSpend: 50, expiryMonths: 12, birthdayPoints: 100, birthdayDays: 7 }, content.get().loyalty || {});
  const pointsOn = () => feature('points') && Number(L().percent) > 0;
  const rid = (p) => `${p}${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;

  // Phone numbers are compared as the 10 digits of a Nepali mobile (98XXXXXXXX); +977 and spaces are ignored.
  function normPhone(p) {
    let d = String(p || '').replace(/\D/g, '');
    if (d.length === 13 && d.startsWith('977')) d = d.slice(3);
    if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return d.length >= 7 && d.length <= 15 ? d : '';
  }
  const normEmail = (e) => { const t = String(e || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 120 ? t : ''; };
  const DEVICE = /^[a-f0-9]{16,64}$/;
  const deviceOf = (v) => (typeof v === 'string' && DEVICE.test(v) ? v : '');

  /* ---------- points ledger ---------- */
  const monthsFrom = (ts, m) => { const d = new Date(ts); d.setMonth(d.getMonth() + Number(m || 12)); return d.toISOString(); };
  // Works out a phone's points from its ledger lines: oldest points are spent first, and lots expire.
  function pointsOf(phone, at) {
    const p = normPhone(phone);
    const now = at || Date.now();
    if (!p) return { balance: 0, lots: [], expired: 0, earned: 0, spent: 0, next: null };
    const lines = points.get().filter((l) => l.phone === p).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    let lots = [];
    let expired = 0;
    let earned = 0;
    let spent = 0;
    const dropOld = (t) => { lots = lots.filter((l) => { if (Date.parse(l.exp) <= t) { expired += l.left; return false; } return true; }); };
    for (const l of lines) {
      const t = Date.parse(l.at);
      dropOld(t);
      const n = Math.round(Number(l.amount) || 0);
      if (n > 0) { lots.push({ left: n, exp: l.exp || monthsFrom(t, L().expiryMonths) }); if (l.kind === 'earn' || l.kind === 'birthday') earned += n; } else if (n < 0) {
        let need = -n;
        if (l.kind === 'spend') spent += need;
        for (const lot of lots) { const take = Math.min(lot.left, need); lot.left -= take; need -= take; if (!need) break; }
        lots = lots.filter((lot) => lot.left > 0);
      }
    }
    dropOld(now);
    lots.sort((a, b) => String(a.exp).localeCompare(String(b.exp)));
    const balance = lots.reduce((s, l) => s + l.left, 0);
    return { balance, lots, expired, earned, spent, next: lots[0] ? { amount: lots[0].left, exp: lots[0].exp } : null };
  }
  async function addPoints(phone, amount, kind, extra) {
    const p = normPhone(phone);
    const n = Math.round(Number(amount) || 0);
    if (!p || !n) return null;
    const line = Object.assign({ id: rid('pt'), at: new Date().toISOString(), phone: p, amount: n, kind }, extra || {});
    if (n > 0 && !line.exp) line.exp = monthsFrom(Date.now(), L().expiryMonths);
    await points.set([...points.get(), line]);
    audit(line.by || '-', `points-${kind} ${n > 0 ? '+' : ''}${n}`, `${p}${line.order ? ' ' + line.order : ''}`);
    return line;
  }
  // How many points an order earns: a share of what was paid in money (points used do not earn points; delivery does not count).
  const earnFor = (o) => Math.floor(Math.max(0, Number(o.subtotal || 0) - Number((o.points && o.points.used) || 0) - Number((o.referral && o.referral.welcome) || 0)) * Number(L().percent) / 100 / (Number(L().rupeesPerPoint) || 1));

  /* ---------- customer sessions ---------- */
  // New passwords need at least 4 characters (26 Nov 2026: points are worth money). Older shorter ones still work.
  const MIN_PW = 4;
  const SHORT_PW = 'Please choose a password of at least 4 characters.';
  const custPublic = (c) => ({
    id: c.id, username: c.username || '', email: c.email || '', phone: c.phone || '', name: c.name || '', address: c.address || '',
    photo: c.photo || '', refCode: c.refCode || '', referred: Boolean(c.referredBy), welcomeDue: G ? G.welcomeDue(c) : 0, favourites: Array.isArray(c.favourites) ? c.favourites : [],
    birthday: c.birthday || '', emailVerified: Boolean(c.emailVerified), phoneVerified: Boolean(c.phoneVerified),
    addresses: Array.isArray(c.addresses) ? c.addresses : [], hidden: Array.isArray(c.hidden) ? c.hidden : [],
    hasPassword: Boolean(c.hash), google: Boolean(c.google), apple: Boolean(c.apple), prefs: Object.assign({ orderUpdates: true, offers: false }, c.prefs || {}), createdAt: c.createdAt,
  });
  // 13 Dec 2026 (owner: "the app never logs a customer out on its own"): a sign-in lasts 10 years and is renewed
  // whenever the app or website asks who is signed in (/api/account/me). Only the customer's own sign out, a password
  // change (other phones), or deleting the account end it.
  const KEEP_DAYS = 3650;
  function issueCust(c) {
    const body = Buffer.from(JSON.stringify({ c: c.id, v: c.v || 0, exp: Date.now() + KEEP_DAYS * 864e5 })).toString('base64url');
    return `${body}.${sign('cust:' + body)}`;
  }
  function readCust(req) {
    const m = /(?:^|;\s*)pm_cust=([^;]+)/.exec(req.headers.cookie || '');
    const bearer = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || '');
    const token = m ? m[1] : bearer ? bearer[1] : '';
    if (!token) return null;
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const good = Buffer.from(sign('cust:' + body));
    const given = Buffer.from(sig);
    if (good.length !== given.length || !crypto.timingSafeEqual(good, given)) return null;
    try {
      const p = JSON.parse(Buffer.from(body, 'base64url').toString());
      if (!(p.exp > Date.now())) return null;
      const c = people.get().find((y) => y.id === p.c);
      if (!c || (c.v || 0) !== (p.v || 0)) return null;
      req.custTok = { exp: p.exp, via: m ? 'cookie' : 'bearer' };
      return c;
    } catch { return null; }
  }
  function custCookie(req, res, token) {
    const secure = req.secure ? '; Secure' : '';
    res.append('Set-Cookie', `pm_cust=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 400 * 86400 : 0}${secure}`);
  }
  const findLogin = (id) => {
    const t = String(id || '').trim().toLowerCase();
    if (!t) return null;
    const ph = /^[+\d][\d\s-]{6,}$/.test(t) ? normPhone(t) : '';
    return people.get().find((c) => (c.username && c.username === t) || (c.email && c.email === t) || (ph && c.phone === ph)) || null;
  };

  /* ---------- one-time codes (email now; SMS once a gateway token is added) ---------- */
  const codes = new Map();
  // signup | reset | change (new email or phone, or confirming the account's own phone) | login (sign in with a code,
  // no password: phone-number sign-in by SMS, next build 7 Dec 2026).
  const PURPOSES = ['signup', 'reset', 'change', 'login'];
  setInterval(() => { const now = Date.now(); for (const [k, v] of codes) if (v.exp < now) codes.delete(k); }, 10 * 60e3).unref();
  const smsOn = () => Boolean(process.env.SPARROW_SMS_TOKEN && process.env.SPARROW_SMS_FROM) || process.env.TEST_SMS === '1';
  // TEST_CODES=1 (local tests only, never on Railway) prints codes in the log instead of sending them.
  const TEST = process.env.TEST_CODES === '1';
  const emailOn = () => TEST || Boolean(process.env.RESEND_API_KEY);
  async function sendEmail(to, subject, text) {
    if (TEST) { console.log('TEST CODE', to, subject); return; }
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Pick Me Cafe <onboarding@resend.dev>', to: [to], subject, text }),
    });
    if (!r.ok) { console.error('Code email failed:', r.status, await r.text().catch(() => '')); throw new Error('We could not send the email. Please check the address and try again.'); }
  }
  // Sparrow SMS (Nepal). Needs SPARROW_SMS_TOKEN and SPARROW_SMS_FROM (the sender name Sparrow gives you). It switches
  // itself on when both are set on Railway (next build, 7 Dec 2026). Sparrow answers JSON with response_code 200 when
  // the message is queued; anything else is a failure (wrong token, no credit, sender not approved).
  // Only Nepali mobile numbers (98/97 + 8 digits). Each SMS costs money, so: at most SMS_PER_HOUR (3) codes an hour and
  // SMS_PER_DAY (8) a day to one number, and SMS_DAILY_MAX (200) for the whole website in a day.
  const nepMobile = (p) => /^9[6-8]\d{8}$/.test(String(p || ''));
  const smsCount = { day: '', n: 0 };
  function smsBudget() {
    const day = new Date().toISOString().slice(0, 10);
    if (smsCount.day !== day) { smsCount.day = day; smsCount.n = 0; }
    return smsCount.n < (Number(process.env.SMS_DAILY_MAX) || 200);
  }
  // Sparrow only accepts calls from whitelisted IPs. Railway Hobby has no fixed outgoing IP, so the call can go through a
  // fixed-IP proxy: SPARROW_PROXY_URL = http(s)://user:pass@host:port (HTTP CONNECT). Without it, a plain request.
  // SOCKS5 (Fixie's free app was made as SOCKS): no library, RFC 1928 + username/password (RFC 1929).
  function socksTunnel(u, host, port) {
    const net = require('net');
    return new Promise((resolve, reject) => {
      const user = decodeURIComponent(u.username || ''); const pass = decodeURIComponent(u.password || '');
      const sock = net.connect(Number(u.port) || 1080, u.hostname);
      let step = 0; let buf = Buffer.alloc(0);
      const fail = (m) => { sock.destroy(); reject(new Error('The SMS proxy refused: ' + m)); };
      sock.setTimeout(15000, () => fail('no answer in 15 s'));
      sock.on('error', (e) => reject(e));
      sock.on('connect', () => sock.write(Buffer.from(user ? [5, 2, 0, 2] : [5, 1, 0])));
      const connectReq = () => { const h = Buffer.from(host); step = 2; sock.write(Buffer.concat([Buffer.from([5, 1, 0, 3, h.length]), h, Buffer.from([port >> 8, port & 255])])); };
      sock.on('data', function onData(d) {
        buf = Buffer.concat([buf, d]);
        if (step === 0 && buf.length >= 2) {
          const m = buf[1]; buf = buf.slice(2);
          if (m === 2) { const a = Buffer.from(user); const b = Buffer.from(pass); step = 1; sock.write(Buffer.concat([Buffer.from([1, a.length]), a, Buffer.from([b.length]), b])); }
          else if (m === 0) connectReq(); else fail('no usable login method');
        } else if (step === 1 && buf.length >= 2) {
          if (buf[1] !== 0) return fail('wrong proxy login'); buf = buf.slice(2); connectReq();
        } else if (step === 2 && buf.length >= 5) {
          if (buf[1] !== 0) return fail('connect error ' + buf[1]);
          const len = buf[3] === 1 ? 10 : buf[3] === 4 ? 22 : 7 + buf[4];
          if (buf.length < len) return;
          sock.removeListener('data', onData); sock.setTimeout(0); resolve(sock);
        }
      });
    });
  }
  function sparrowPost(form) {
    const https = require('https'); const http = require('http'); const tls = require('tls');
    const opts = { method: 'POST', hostname: 'api.sparrowsms.com', path: '/v2/sms/', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(form), Connection: 'close', 'User-Agent': 'PickMeCafe-Website' } };
    const send = (extra) => new Promise((resolve, reject) => {
      const q = https.request({ ...opts, ...extra }, (res) => { let d = ''; res.setEncoding('utf8'); res.on('data', (c) => { if (d.length < 20000) d += c; }); res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: d })); });
      q.setTimeout(15000, () => q.destroy(new Error('Sparrow did not answer in 15 s')));
      q.on('error', reject); q.end(form);
    });
    const px = process.env.SPARROW_PROXY_URL;
    if (!px) return send({});
    let su; try { su = new URL(px); } catch { return Promise.reject(new Error('SPARROW_PROXY_URL is not a valid address')); }
    if (/^socks5?h?:$/.test(su.protocol)) return socksTunnel(su, 'api.sparrowsms.com', 443).then((socket) => {
      const s = tls.connect({ socket, servername: 'api.sparrowsms.com' });
      s.on('error', () => {});
      return send({ createConnection: () => s }).finally(() => s.destroy());
    });
    return new Promise((resolve, reject) => {
      const u = su;
      const auth = u.username ? 'Basic ' + Buffer.from(decodeURIComponent(u.username) + ':' + decodeURIComponent(u.password)).toString('base64') : null;
      const mod = u.protocol === 'https:' ? https : http;
      const c = mod.request({ method: 'CONNECT', hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: 'api.sparrowsms.com:443', headers: { Host: 'api.sparrowsms.com:443', ...(auth ? { 'Proxy-Authorization': auth } : {}) } });
      c.setTimeout(15000, () => c.destroy(new Error('The SMS proxy did not answer in 15 s')));
      c.on('connect', (res, socket) => {
        if (res.statusCode !== 200) { socket.destroy(); return reject(new Error('The SMS proxy refused: ' + res.statusCode)); }
        const s = tls.connect({ socket, servername: 'api.sparrowsms.com' });
        s.on('error', () => {}); // a reset after the answer must not stop the server
        send({ createConnection: () => s }).then((r) => { s.destroy(); resolve(r); }, (e) => { s.destroy(); reject(e); });
      });
      c.on('error', reject); c.end();
    });
  }
  // The free Fixie plan (owner, 13 Dec 2026: no paid plans) allows only SPARROW_PROXY_MONTHLY (500, Fixie Tricycle) calls a month.
  // Codes come first: order SMS may use at most SMS_ORDER_SHARE (40%) of the month, and only the essential events
  // (on the way, cancelled); 2 are kept for the owner's test. Counted in sms-month.json (survives restarts).
  const smsMonth = new Store('sms-month.json', { month: '', n: 0, warned: '' });
  const proxyMax = () => (process.env.SPARROW_PROXY_URL ? Math.max(1, Number(process.env.SPARROW_PROXY_MONTHLY) || 500) : 0);
  function monthUsed() {
    const m = smsMonth.get(); const month = new Date().toISOString().slice(0, 7);
    if (m.month !== month) { smsMonth.set({ month, n: 0, warned: '' }); return 0; }
    return m.n || 0;
  }
  function monthRoom(kind) {
    const max = proxyMax(); if (!max) return true;
    const used = monthUsed();
    if (kind === 'test') return used < max;
    if (kind === 'order') return used < Math.floor(max * (Number(process.env.SMS_ORDER_SHARE) || 0.4));
    return used < max - 2;
  }
  function monthCount() {
    if (!proxyMax()) return;
    const m = smsMonth.get(); const n = (m.n || 0) + 1; const max = proxyMax();
    const warn = n >= Math.ceil(max * 0.8) && m.warned !== m.month;
    smsMonth.set({ ...m, n, warned: warn ? m.month : m.warned });
    if (warn) { console.error(`SMS: ${n} of ${max} this month (free proxy limit). Codes keep going until ${max - 2}; order SMS stopped.`); try { if (x.ownerNotice) x.ownerNotice(`SMS: ${n} of ${max} used this month`, 'The free SMS route is nearly used up. Sign-in codes still go by SMS until the limit, then by email only. It starts again on the 1st.'); } catch (e) { /* notice is optional */ } }
  }
  // 13 Dec 2026 (owner: "no customer gets more than about 20 a month"): at most SMS_PER_MONTH (20) codes per number
  // a calendar month, kept in sms-month.json `per` { number: count } (cleared on the 1st).
  function numberRoom(to) { monthUsed(); const per = smsMonth.get().per || {}; return (per[to] || 0) < (Number(process.env.SMS_PER_MONTH) || 20); }
  function numberCount(to) { monthUsed(); const m = smsMonth.get(); const per = Object.assign({}, m.per); per[to] = (per[to] || 0) + 1; smsMonth.set({ ...m, per }); }
  async function sendSms(to, text, kind = 'code') {
    if (!smsBudget()) { console.error('Code SMS: the daily limit for the website is reached'); throw new Error('We cannot send more SMS codes today. Please use your email, or try again tomorrow.'); }
    if (!monthRoom(kind)) { console.error(`SMS (${kind}) not sent: the monthly limit of the free SMS route is reached`); throw new Error(kind === 'order' ? 'Order SMS are paused for this month (free SMS limit).' : 'We cannot send SMS codes right now. Please use your email instead.'); }
    smsCount.n += 1;
    monthCount();
    if (kind === 'code') numberCount(to);
    if (TEST) { console.log('TEST CODE', to, text); return; }
    const body = new URLSearchParams({ token: process.env.SPARROW_SMS_TOKEN, from: process.env.SPARROW_SMS_FROM, to, text });
    let r; let j = null; let raw = '';
    try { r = await sparrowPost(body.toString()); raw = r.text; try { j = JSON.parse(raw); } catch { j = null; } } catch (e) { raw = e.message; }
    if (!r || !r.ok || (j && Number(j.response_code) !== 200)) { console.error('Code SMS failed:', r ? r.status : '-', raw.slice(0, 300)); throw new Error('We could not send the SMS. Please try again or use your email.'); }
  }
  /* ---------- 13 Dec 2026: SMS to customers about their order (Sparrow) ----------
   * Events: received (staff received it), ready (pickup only), onway (the rider left), cancelled. Each event is sent
   * once per order, only to a Nepali mobile, only while SMS is on (Railway variables) and its switch is on in
   * Admin > SMS to customers. Counts toward the same daily limit as the codes. Never throws. */
  const smsSent = new Set();
  const smsLog = [];
  const ORDER_SMS = ['received', 'ready', 'onway', 'cancelled'];
  async function orderSms(o, ev) {
    try {
      const cfg = content.get().sms || {};
      if (!smsOn() || cfg.orders === false || !ORDER_SMS.includes(ev) || cfg[ev] === false || !o || !o.id) return false;
      if (ev === 'ready' && o.type !== 'pickup') return false;
      if (proxyMax() && !['onway', 'cancelled'].includes(ev)) return false; // free proxy: essentials only
      const to = String(o.phone || '').replace(/\D/g, '').slice(-10);
      if (!nepMobile(to)) return false;
      const key = `${o.id}:${ev}`;
      if (smsSent.has(key) || (o.sms && o.sms[ev])) return false;
      smsSent.add(key);
      const c = content.get();
      const host = String(process.env.PUBLIC_HOST || 'pickmecafe.com.np').trim();
      const link = o.key ? `https://${host}/t/${o.id}/${o.key}` : `https://${host}`;
      const rider = o.driver ? [o.driver.name, o.driver.phone].filter(Boolean).join(' ') : 'our rider';
      const text = String(cfg[`${ev}Text`] || '').replace(/\{id\}/g, o.id).replace(/\{link\}/g, link).replace(/\{rider\}/g, rider).replace(/\{phone\}/g, (c.brand && c.brand.phone) || '').slice(0, 450);
      if (!text.trim()) return false;
      await sendSms(to, text, 'order');
      o.sms = Object.assign({}, o.sms, { [ev]: new Date().toISOString() });
      smsLog.unshift({ at: new Date().toISOString(), order: o.id, ev, to: `${to.slice(0, 3)}*****${to.slice(-2)}`, ok: true });
      return true;
    } catch (e) {
      smsLog.unshift({ at: new Date().toISOString(), order: o && o.id, ev, ok: false, error: e.message });
      console.error('Order SMS failed:', o && o.id, ev, e.message);
      return false;
    } finally { smsLog.length = Math.min(smsLog.length, 50); }
  }
  // Owner: is SMS on, how many today, the last messages, and a test message to any Nepali mobile.
  app.get('/api/admin/sms', admin, (req, res) => { smsBudget(); res.json({ on: smsOn(), test: TEST, sentToday: smsCount.n, dailyMax: Number(process.env.SMS_DAILY_MAX) || 200, month: proxyMax() ? { used: monthUsed(), max: proxyMax(), orders: Math.floor(proxyMax() * (Number(process.env.SMS_ORDER_SHARE) || 0.4)) } : null, log: smsLog.slice(0, 20) }); });
  app.post('/api/admin/sms/test', admin, json, async (req, res) => {
    const to = String((req.body || {}).phone || '').replace(/\D/g, '').slice(-10);
    if (!nepMobile(to)) return bad(res, 'Type a Nepali mobile number (98XXXXXXXX).');
    if (!smsOn()) return bad(res, 'SMS is not switched on yet: SPARROW_SMS_TOKEN and SPARROW_SMS_FROM are not set on Railway.');
    try { await sendSms(to, 'Pick Me Cafe: this is a test message. SMS works!', 'test'); audit(who(req), 'sms-test', to.slice(-4)); res.json({ ok: true }); } catch (e) { bad(res, e.message); }
  });
  const sendLimit = new Map();
  function tooMany(key, max, ms) {
    const now = Date.now();
    const list = (sendLimit.get(key) || []).filter((t) => now - t < ms);
    if (list.length >= max) return true;
    list.push(now);
    sendLimit.set(key, list);
    return false;
  }
  function ticket(data) {
    const body = Buffer.from(JSON.stringify(Object.assign({ exp: Date.now() + 30 * 60e3 }, data))).toString('base64url');
    return `${body}.${sign('ticket:' + body)}`;
  }
  function readTicket(t, purpose) {
    const [body, sig] = String(t || '').split('.');
    if (!body || !sig) return null;
    const good = Buffer.from(sign('ticket:' + body));
    const given = Buffer.from(sig);
    if (good.length !== given.length || !crypto.timingSafeEqual(good, given)) return null;
    try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() && p.purpose === purpose ? p : null; } catch { return null; }
  }

  // GOOGLE_CLIENT_ID = the website's client (more may follow, comma-separated); the phone app's own clients are
  // GOOGLE_IOS_CLIENT_ID and GOOGLE_ANDROID_CLIENT_ID. Sign-in tokens from any of them are accepted.
  const googleWeb = () => String(process.env.GOOGLE_CLIENT_ID || '').split(',').map((v) => v.trim()).filter(Boolean);
  const googleApp = () => ({ ios: String(process.env.GOOGLE_IOS_CLIENT_ID || '').trim(), android: String(process.env.GOOGLE_ANDROID_CLIENT_ID || '').trim() });
  const googleIds = () => [...googleWeb(), googleApp().ios, googleApp().android].filter(Boolean);
  app.get('/api/account/config', (req, res) => {
    res.json({ on: feature('accounts'), email: emailOn(), sms: smsOn(), smsLogin: feature('accounts') && smsOn(), points: pointsOn(), loyalty: L(), google: feature('accounts') && feature('googleSignIn') && googleWeb().length ? googleWeb()[0] : '', googleApp: feature('accounts') && feature('googleSignIn') && googleWeb().length ? { web: googleWeb()[0], ...googleApp() } : null, apple: feature('accounts') });
  });

  /* ---------- Sign in with Google (website now, app later) and Sign in with Apple (app) ----------
   * The browser or app gets a signed ID token from Google or Apple; the server checks its signature with their
   * public keys, the audience (our client id / app id) and the issuer, then signs the person in. A first sign-in
   * makes an account with the verified email (no password: one can be set later in Settings). */
  const jwksCache = new Map();
  async function jwks(url) {
    const hit = jwksCache.get(url);
    if (hit && hit.until > Date.now()) return hit.keys;
    const r = await fetch(url);
    if (!r.ok) throw new Error('keys');
    const keys = (await r.json()).keys || [];
    jwksCache.set(url, { keys, until: Date.now() + 6 * 3600e3 });
    return keys;
  }
  const b64json = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  async function verifyIdToken(token, url, issuers, audiences) {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) throw new Error('bad token');
    const head = b64json(parts[0]);
    const body = b64json(parts[1]);
    if (head.alg !== 'RS256') throw new Error('bad alg');
    let key = (await jwks(url)).find((k) => k.kid === head.kid);
    if (!key) { jwksCache.delete(url); key = (await jwks(url)).find((k) => k.kid === head.kid); }
    if (!key) throw new Error('unknown key');
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
    if (!ok) throw new Error('bad signature');
    const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
    if (!issuers.includes(body.iss) || !aud.some((a) => audiences.includes(a)) || !(body.exp * 1000 > Date.now() - 60e3)) throw new Error('not for us');
    return body;
  }
  async function signInWith(provider, sub, email, name, req, res) {
    const list = people.get();
    let c = list.find((y) => y[provider] === sub) || (email ? list.find((y) => y.email === email) : null);
    if (!c) {
      c = { id: 'c_' + crypto.randomBytes(8).toString('hex'), username: '', email: email || '', phone: '', name: name || '', address: '', birthday: '', emailVerified: Boolean(email), phoneVerified: false, v: 1, createdAt: new Date().toISOString(), prefs: { orderUpdates: true, offers: false } };
      list.push(c);
      audit('customer:' + c.id, `account-created-${provider}`, email || '');
    }
    c[provider] = sub;
    if (email && !c.email) c.email = email;
    if (email && c.email === email) c.emailVerified = true;
    if (name && !c.name) c.name = name;
    c.lastLoginAt = new Date().toISOString();
    await people.set(list);
    const token = issueCust(c);
    custCookie(req, res, token);
    res.json({ ok: true, token, me: custPublic(c) });
  }
  app.post('/api/account/google', limit('google', 40, 15 * 60e3), json, async (req, res) => {
    if (!feature('accounts') || !feature('googleSignIn') || !googleIds().length) return bad(res, 'Google sign-in is not on at the moment.');
    try {
      const t = await verifyIdToken(req.body.credential, 'https://www.googleapis.com/oauth2/v3/certs', ['accounts.google.com', 'https://accounts.google.com'], googleIds());
      if (!t.email || t.email_verified === false) return bad(res, 'Your Google account has no confirmed email.');
      await signInWith('google', String(t.sub), normEmail(t.email), str(t.name, 80), req, res);
    } catch (e) { console.error('Google sign-in:', e.message); bad(res, 'Google sign-in did not work. Please try again.'); }
  });
  // Sign in with Apple (phone app). The audience is the app's bundle id.
  app.post('/api/account/apple', limit('apple', 40, 15 * 60e3), json, async (req, res) => {
    if (!feature('accounts')) return bad(res, 'Accounts are switched off at the moment.');
    try {
      const t = await verifyIdToken(req.body.identityToken, 'https://appleid.apple.com/auth/keys', ['https://appleid.apple.com'], [process.env.APPLE_BUNDLE_ID || 'np.com.pickmecafe.app']);
      const name = str([req.body.givenName, req.body.familyName].filter(Boolean).join(' '), 80);
      await signInWith('apple', String(t.sub), normEmail(t.email), name, req, res);
    } catch (e) { console.error('Apple sign-in:', e.message); bad(res, 'Sign in with Apple did not work. Please try again.'); }
  });
  // Step 1: send a 6-digit code to an email (or phone, when SMS is on).
  app.post('/api/account/code', limit('code', 12, 60 * 60e3), json, async (req, res) => {
    if (!feature('accounts')) return bad(res, 'Accounts are switched off at the moment.');
    const purpose = PURPOSES.includes(req.body.purpose) ? req.body.purpose : 'signup';
    const email = normEmail(req.body.to);
    const phone = email ? '' : normPhone(req.body.to);
    if (!email && !phone) return bad(res, 'Please type your email address (or phone number).');
    if (phone && !smsOn()) return bad(res, 'Codes by SMS are not on yet. Please use your email address.');
    if (phone && !nepMobile(phone)) return bad(res, 'Codes by SMS go to Nepali mobile numbers only (98XXXXXXXX). Please use your email for other numbers.');
    if (email && !emailOn()) return bad(res, 'Codes by email are not set up yet. Please ask at the counter.');
    const to = email || phone;
    const me = readCust(req);
    const exists = people.get().find((c) => (email ? c.email === email : c.phone === phone));
    if (purpose === 'signup' && exists && exists.hash) return bad(res, 'There is already an account with this. Sign in, or choose "Forgot password".');
    // 13 Dec 2026 (owner: "for login, signup, password, use these codes"): a sign-in code to a phone number with no
    // account yet makes the account when the code is checked (/api/account/code-login).
    const isNew = purpose === 'login' && !exists && Boolean(phone);
    if ((purpose === 'reset' || purpose === 'login') && !exists && !isNew) return bad(res, 'We could not find an account with this. Check it, or create a new account.');
    // "change" also confirms the account's own phone number (Account and security > Confirm my phone).
    if (purpose === 'change' && !me) return res.status(401).json({ error: 'Please sign in.' });
    if (purpose === 'change' && exists && exists.id !== me.id && !(phone && codeOnly(exists))) return bad(res, 'Another account already uses this.');
    if (tooMany('to:' + to, 5, 60 * 60e3)) return res.status(429).json({ error: 'Too many codes for this address. Please wait an hour.' });
    if (phone && !numberRoom(phone)) return res.status(429).json({ error: 'This number has had its SMS codes for this month. Please use your email, or ask us at the counter.' });
    if (phone && (tooMany('sms-h:' + phone, Number(process.env.SMS_PER_HOUR) || 3, 60 * 60e3) || tooMany('sms-d:' + phone, Number(process.env.SMS_PER_DAY) || 8, 24 * 3600e3))) return res.status(429).json({ error: 'Too many SMS codes for this number. Please wait an hour, or use your email.' });
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    codes.set(`${purpose}:${to}`, { code, exp: Date.now() + 10 * 60e3, tries: 0 });
    const cafe = content.get().brand.name;
    try {
      if (email) await sendEmail(email, `${code} is your ${cafe} code`, `Your ${cafe} code is ${code}.\n\nIt works for 10 minutes. If you did not ask for it, you can ignore this email.`);
      else await sendSms(phone, `${code} is your ${cafe} code. It works for 10 minutes.`);
    } catch (e) { codes.delete(`${purpose}:${to}`); return bad(res, e.message); }
    res.json({ ok: true, to, by: email ? 'email' : 'sms', ...(isNew ? { isNew: true } : {}) });
  });
  // Step 2: check the code. Gives a short-lived ticket for the next step.
  app.post('/api/account/verify', limit('verify', 40, 30 * 60e3), json, (req, res) => {
    const purpose = PURPOSES.includes(req.body.purpose) ? req.body.purpose : 'signup';
    const email = normEmail(req.body.to);
    const to = email || normPhone(req.body.to);
    const k = `${purpose}:${to}`;
    const c = codes.get(k);
    if (!c || c.exp < Date.now()) return bad(res, 'That code has run out. Please ask for a new one.');
    c.tries += 1;
    if (c.tries > 6) { codes.delete(k); return bad(res, 'Too many wrong codes. Please ask for a new one.'); }
    if (String(req.body.code || '').replace(/\D/g, '') !== c.code) return bad(res, 'That code is not right. Please check it.');
    codes.delete(k);
    res.json({ ok: true, ticket: ticket({ purpose, to, kind: email ? 'email' : 'phone' }) });
  });
  // Step 3: make the account. Any login ID and any password (the owner chose no limits); only the ID must be free.
  app.post('/api/account/register', limit('register', 20, 60 * 60e3), json, async (req, res) => {
    if (!feature('accounts')) return bad(res, 'Accounts are switched off at the moment.');
    const t = readTicket(req.body.ticket, 'signup');
    if (!t) return bad(res, 'Please verify your email or phone again (the code was more than 30 minutes ago).');
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password) return bad(res, 'Please choose a password.');
    if (password.length < MIN_PW) return bad(res, SHORT_PW);
    if (password.length > 200) return bad(res, 'That password is too long.');
    const username = str(req.body.username, 60).toLowerCase();
    const list = people.get();
    if (username && list.some((c) => c.username === username || c.email === username)) return bad(res, 'That login ID is taken. Please choose another.');
    const phone = t.kind === 'phone' ? t.to : normPhone(req.body.phone);
    if (req.body.phone && !phone) return bad(res, 'That phone number does not look right.');
    if (phone && list.some((c) => c.phone === phone && c.hash)) return bad(res, 'Another account already uses this phone number. Sign in to it, or ask us at the counter.');
    const email = t.kind === 'email' ? t.to : '';
    if (email && list.some((c) => c.email === email && c.hash)) return bad(res, 'There is already an account with this email. Sign in, or choose "Forgot password".');
    // An account restored from a backup has no password: signing up again with its email takes it over.
    const old = email ? list.find((y) => y.email === email && !y.hash) : null;
    if (old) {
      Object.assign(old, makeHash(password), { username: username || old.username || '', phone: phone || old.phone || '', name: str(req.body.name, 80) || old.name || '', emailVerified: true, v: (old.v || 0) + 1, lastLoginAt: new Date().toISOString() });
      if (phone && phone !== old.phone) old.phoneVerified = t.kind === 'phone';
      await people.set(list);
      const token = issueCust(old);
      custCookie(req, res, token);
      return res.json({ ok: true, token, me: custPublic(old) });
    }
    const c = {
      id: 'c_' + crypto.randomBytes(8).toString('hex'), username, email, phone,
      name: str(req.body.name, 80), address: '', birthday: '',
      emailVerified: Boolean(email), phoneVerified: t.kind === 'phone',
      ...makeHash(password), v: 1, createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), prefs: { orderUpdates: true, offers: Boolean(req.body.offers) },
    };
    await people.set([...list, c]);
    audit('customer:' + c.id, 'account-created', email || phone);
    // Version 16: a friend's referral code typed at sign-up.
    let refError = '';
    if (G && req.body.ref) refError = (await G.link(c, req.body.ref)) || '';
    const token = issueCust(c);
    custCookie(req, res, token);
    res.json({ ok: true, token, me: custPublic(people.get().find((y) => y.id === c.id) || c), ...(refError ? { refError } : {}) });
  });
  const custFails = new Map();
  app.post('/api/account/login', limit('clogin', 40, 15 * 60e3), json, async (req, res) => {
    const f = custFails.get(req.ip);
    if (f && f.reset > Date.now() && f.n >= 12) return res.status(429).json({ error: 'Too many wrong passwords. Please wait 15 minutes, or choose "Forgot password".' });
    const c = findLogin(req.body.id);
    if (!c || !checkHash(c, req.body.password)) {
      const g = f && f.reset > Date.now() ? f : { n: 0, reset: Date.now() + 15 * 60e3 };
      g.n += 1;
      custFails.set(req.ip, g);
      return res.status(401).json({ error: 'Wrong login ID or password.' });
    }
    c.lastLoginAt = new Date().toISOString();
    await people.set(people.get());
    const token = issueCust(c);
    custCookie(req, res, token);
    res.json({ ok: true, token, me: custPublic(c) });
  });
  app.post('/api/account/logout', (req, res) => { custCookie(req, res, ''); res.json({ ok: true }); });
  app.post('/api/account/reset', limit('reset', 20, 60 * 60e3), json, async (req, res) => {
    const t = readTicket(req.body.ticket, 'reset');
    if (!t) return bad(res, 'Please verify your email or phone again (the code was more than 30 minutes ago).');
    const c = people.get().find((y) => (t.kind === 'email' ? y.email === t.to : y.phone === t.to));
    if (!c) return bad(res, 'We could not find that account.');
    if (typeof req.body.password !== 'string' || !req.body.password) return bad(res, 'Please choose a new password.');
    if (req.body.password.length < MIN_PW) return bad(res, SHORT_PW);
    Object.assign(c, makeHash(req.body.password));
    c.v = (c.v || 0) + 1;
    if (t.kind === 'email') c.emailVerified = true; else c.phoneVerified = true;
    await people.set(people.get());
    audit('customer:' + c.id, 'password-reset');
    const token = issueCust(c);
    custCookie(req, res, token);
    res.json({ ok: true, token, me: custPublic(c) });
  });

  // Sign in with a code (SMS to the account's phone, or email): the ticket from /api/account/verify with purpose "login".
  app.post('/api/account/code-login', limit('codelogin', 20, 60 * 60e3), json, async (req, res) => {
    if (!feature('accounts')) return bad(res, 'Accounts are switched off at the moment.');
    const t = readTicket(req.body.ticket, 'login');
    if (!t) return bad(res, 'Please ask for a new code (the last one was more than 30 minutes ago).');
    let c = people.get().find((y) => (t.kind === 'email' ? y.email === t.to : y.phone === t.to));
    let created = false;
    if (!c && t.kind === 'phone') {
      c = {
        id: 'c_' + crypto.randomBytes(8).toString('hex'), username: '', email: '', phone: t.to,
        name: str(req.body.name, 80), address: '', birthday: '', emailVerified: false, phoneVerified: true,
        v: 1, createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), prefs: { orderUpdates: true, offers: Boolean(req.body.offers) },
      };
      await people.set([...people.get(), c]);
      audit('customer:' + c.id, 'account-created', t.to + ' (sms code)');
      created = true;
      if (G && req.body.ref) { try { await G.link(c, req.body.ref); } catch (e) { /* a bad code does not stop the sign-in */ } }
      c = people.get().find((y) => y.id === c.id) || c;
    }
    if (!c) return bad(res, 'We could not find that account.');
    if (t.kind === 'email') c.emailVerified = true; else c.phoneVerified = true;
    c.lastLoginAt = new Date().toISOString();
    await people.set(people.get());
    audit('customer:' + c.id, `signin-code-${t.kind}`);
    const token = issueCust(c);
    custCookie(req, res, token);
    res.json({ ok: true, token, me: custPublic(c), ...(created ? { created: true } : {}) });
  });

  const needCust = (req, res, next) => {
    const c = readCust(req);
    if (!c) return res.status(401).json({ error: 'Please sign in.' });
    req.cust = c;
    next();
  };
  // Orders a person may see: placed while signed in, placed with their confirmed phone, or placed with their
  // phone from this same browser or phone.
  const orderView = (o) => ({
    id: o.id, key: o.key, status: o.status, paid: Boolean(o.paid), type: o.type, tableNo: o.tableNo || '', total: o.total, subtotal: o.subtotal,
    deliveryFee: o.deliveryFee || 0, createdAt: o.createdAt, schedule: o.schedule, hasWhole: Boolean(o.hasWhole),
    points: o.points ? { used: o.points.used || 0, asked: o.points.asked || 0, approved: o.points.approved } : null, pointsEarned: o.pointsEarned || 0, wheel: o.wheel ? { percent: o.wheel.percent, amount: o.wheel.amount } : null,
    lines: (o.lines || []).map((l) => ({ itemId: l.itemId, name: l.name, label: l.label, qty: l.qty, price: l.price, extras: l.extras || [], extraIds: l.extraIds || [], whole: Boolean(l.whole) })),
  });
  function visibleOrders(c, phone, device) {
    const p = normPhone(phone || (c && c.phone));
    const dev = deviceOf(device);
    return orders.get().filter((o) => {
      if (c && o.customerId === c.id) return true;
      const same = p && normPhone(o.phone) === p;
      if (same && c && c.phoneVerified && c.phone === p) return true;
      return same && dev && o.device === dev;
    }).slice(0, 100);
  }
  // Points page (next build, 7 Dec 2026): the newest 40 ledger lines as history (kind, amount, date, order).
  const HIST = { earn: 'Order', spend: 'Used on an order', refund: 'Given back (order cancelled)', reverse: 'Taken back (order cancelled)', adjust: 'From the cafe', birthday: 'Birthday gift', closed: 'Closed', referral: 'Friend you referred', expire: 'Ran out', cashback: 'Cashback from the wheel' };
  const historyOf = (phone) => {
    const p = normPhone(phone);
    return points.get().filter((l) => l.phone === p).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40)
      .map((l) => ({ at: l.at, amount: Math.round(Number(l.amount) || 0), kind: l.kind, what: HIST[l.kind] || l.kind, order: l.order || '', note: l.kind === 'adjust' ? str(l.note, 80) : '' }));
  };
  const pointsView = (phone) => { const r = pointsOf(phone); return { balance: r.balance, next: r.next, earned: r.earned, spent: r.spent, expired: r.expired, history: historyOf(phone) }; };
  function meView(c, device) {
    const gone = new Set(Array.isArray(c.hidden) ? c.hidden : []);
    const list = visibleOrders(c, c.phone, device).filter((o) => !gone.has(o.id));
    const fromHere = Boolean(c.phone && list.some((o) => normPhone(o.phone) === c.phone && o.device === deviceOf(device)));
    return {
      me: custPublic(c), orders: list.map(orderView),
      points: pointsOn() && c.phone && (c.phoneVerified || fromHere) ? pointsView(c.phone) : null,
      canSpend: Boolean(c.phone && c.phoneVerified),
    };
  }
  app.get('/api/account/me', (req, res) => {
    const c = readCust(req);
    if (!c) return res.json({ me: null });
    // Renew: an app token with less than 9 years left gets a new one (old 180-day tokens included); the website's
    // cookie is set again (browsers keep a cookie at most 400 days).
    const t = req.custTok || {};
    const out = meView(c, req.query.device);
    if (t.via === 'bearer' && t.exp < Date.now() + 9 * 365 * 864e5) out.token = issueCust(c);
    if (t.via === 'cookie') custCookie(req, res, issueCust(c));
    res.json(out);
  });
  app.patch('/api/account/me', needCust, json, async (req, res) => {
    const c = req.cust;
    const b = req.body || {};
    if (b.name !== undefined) c.name = str(b.name, 80);
    if (b.address !== undefined) c.address = str(b.address, 300);
    if (b.username !== undefined) {
      const u = str(b.username, 60).toLowerCase();
      if (u && people.get().some((y) => y.id !== c.id && (y.username === u || y.email === u))) return bad(res, 'That login ID is taken. Please choose another.');
      c.username = u;
    }
    if (b.phone !== undefined) {
      const p = b.phone ? normPhone(b.phone) : '';
      if (b.phone && !p) return bad(res, 'That phone number does not look right.');
      if (p && people.get().some((y) => y.id !== c.id && y.phone === p && y.hash)) return bad(res, 'Another account already uses this phone number. Ask us at the counter if it is yours.');
      if (p !== c.phone) { c.phone = p; c.phoneVerified = false; }
    }
    // The birthday can be set once by the customer (the owner can change it in admin), so birthday points stay fair.
    if (b.birthday !== undefined && !c.birthday) {
      const m = /^(\d{2})-(\d{2})$/.exec(String(b.birthday || ''));
      if (b.birthday && !(m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) >= 1 && Number(m[2]) <= 31)) return bad(res, 'Please choose the month and day of your birthday.');
      c.birthday = b.birthday || '';
    }
    // Several delivery addresses (version 1.0.5 of the app): { id, label, text, lat, lng }, at most 10.
    if (Array.isArray(b.addresses)) {
      c.addresses = b.addresses.slice(0, 10).map((a) => {
        const lat = Number(a && a.lat); const lng = Number(a && a.lng);
        return { id: str(a && a.id, 40) || crypto.randomBytes(4).toString('hex'), label: str(a && a.label, 40), text: str(a && a.text, 300), ...(Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : {}) };
      }).filter((a) => a.text);
      if (c.addresses[0]) c.address = c.addresses[0].text;
    }
    // Past orders the customer removed from their list (the cafe keeps them).
    if (Array.isArray(b.favourites)) c.favourites = [...new Set(b.favourites.map((x) => str(x, 60)).filter(Boolean))].slice(0, 100); // version 16
    if (Array.isArray(b.hide)) c.hidden = [...new Set([...(Array.isArray(c.hidden) ? c.hidden : []), ...b.hide.map((x) => str(x, 40)).filter(Boolean)])].slice(-300);
    let fresh = '';
    if (b.prefs && typeof b.prefs === 'object') c.prefs = { orderUpdates: b.prefs.orderUpdates !== false, offers: Boolean(b.prefs.offers) };
    if (typeof b.password === 'string' && b.password) {
      if (b.password.length < MIN_PW) return bad(res, SHORT_PW);
      if (c.hash && !checkHash(c, b.current)) return res.status(401).json({ error: 'That is not the current password. Try it again, or choose Forgot password.' });
      Object.assign(c, makeHash(b.password));
      c.v = (c.v || 0) + 1;
      fresh = issueCust(c);
      custCookie(req, res, fresh);
    }
    await people.set(people.get());
    // A new password signs out other phones; this phone gets a new token so it stays signed in.
    res.json(Object.assign(meView(c, b.device), fresh ? { token: fresh } : {}));
  });
  // Change the account's email (with a code sent to the new address).
  app.post('/api/account/email', needCust, json, async (req, res) => {
    const t = readTicket(req.body.ticket, 'change');
    if (!t) return bad(res, 'Please verify the new address again.');
    const c = req.cust;
    if (t.kind === 'email') { c.email = t.to; c.emailVerified = true; } else { c.phone = t.to; c.phoneVerified = true; }
    if (t.kind === 'phone') await mergeInto(c, t.to);
    await people.set(people.get());
    res.json(meView(c, req.body.device));
  });
  // 13 Dec 2026 (owner: email, phone, Google and password must reach one account): an account made only by an SMS code
  // (no password, email, Google or Apple) whose phone is confirmed by another account is folded into it: its orders,
  // addresses, favourites and hidden orders move over. Points already belong to the phone number, so they stay.
  function codeOnly(y) { return y && !y.hash && !y.email && !y.google && !y.apple; }
  async function mergeInto(c, phone) {
    const others = people.get().filter((y) => y.id !== c.id && y.phone === phone && codeOnly(y));
    if (!others.length) return;
    const list = orders.get(); let touched = false;
    for (const y of others) {
      for (const o of list) if (o.customerId === y.id) { o.customerId = c.id; touched = true; }
      const addr = [...(c.addresses || []), ...(y.addresses || [])].filter((a, i, all) => a && all.findIndex((b) => b && b.text === a.text) === i).slice(0, 10);
      c.addresses = addr;
      c.favourites = [...new Set([...(c.favourites || []), ...(y.favourites || [])])];
      c.hidden = [...new Set([...(c.hidden || []), ...(y.hidden || [])])];
      if (!c.name && y.name) c.name = y.name;
      audit('customer:' + c.id, 'account-merged', y.id);
    }
    if (touched) await orders.set(orders.get());
    const ids = new Set(others.map((y) => y.id));
    await people.set(people.get().filter((y) => !ids.has(y.id)));
  }
  // Delete my account (Apple asks that this works inside the app). Orders stay in the cafe's records without the
  // account; the points on the account's phone are closed.
  app.delete('/api/account/me', needCust, async (req, res) => {
    const c = req.cust;
    const bal = c.phone ? pointsOf(c.phone).balance : 0;
    if (bal > 0) await addPoints(c.phone, -bal, 'closed', { by: 'customer', note: 'Account deleted' });
    const list = orders.get();
    let touched = false;
    for (const o of list) if (o.customerId === c.id) { delete o.customerId; touched = true; }
    if (touched) await orders.set(orders.get());
    await people.set(people.get().filter((y) => y.id !== c.id));
    audit('customer:' + c.id, 'account-deleted');
    custCookie(req, res, '');
    res.json({ ok: true });
  });
  // Without an account: a phone number shows the orders placed with it from this browser or phone, and its points.
  app.post('/api/lookup', limit('lookup', 60, 15 * 60e3), json, (req, res) => {
    const p = normPhone(req.body.phone);
    const dev = deviceOf(req.body.device);
    if (!p) return bad(res, 'Please type your phone number.');
    const list = visibleOrders(null, p, dev);
    res.json({ phone: p, orders: list.map(orderView), points: pointsOn() && list.length ? pointsView(p) : null });
  });

  /* ---------- hooks used by the order routes in server.js ---------- */
  // Called while an order is being placed. Returns an error text, or fills order.customerId and order.points.
  async function onPlace(order, body, req) {
    const c = readCust(req);
    order.device = deviceOf(body.device);
    if (c) {
      order.customerId = c.id;
      if (!order.phone && c.phone) order.phone = c.phone;
      if (!order.name && c.name) order.name = c.name;
    }
    if (G && c) await G.onPlace(order, c);
    const want = Math.max(0, Math.floor(Number(body.usePoints) || 0));
    if (!want) return null;
    if (!pointsOn()) return 'Points are switched off at the moment.';
    const p = normPhone(order.phone);
    if (!p) return 'Please enter your phone number to use your points.';
    const bal = pointsOf(p).balance;
    const min = Number(L().minSpend) || 0;
    const value = Number(L().rupeesPerPoint) || 1;
    const use = Math.min(want, bal, Math.floor(Math.max(0, order.subtotal - ((order.referral && order.referral.welcome) || 0)) / value));
    if (!use) return 'There are no points on this phone number yet.';
    if (use < min) return `You need at least ${min} points to use them.`;
    const sure = Boolean(c && c.phoneVerified && c.phone === p);
    // Points from referrals may be spent by the signed-in account without the phone check (owner, 29 Nov 2026).
    const fromRef = !sure && G && c && c.phone === p && G.refSpendable(c) >= use;
    if (sure || fromRef) {
      order.points = { used: use, value: use * value, approved: true, by: 'customer (signed in)', ...(fromRef ? { referral: true } : {}) };
      order.total = Math.max(0, order.total - use * value);
    } else {
      if (order.payment && order.payment.method !== 'later') return 'To pay now with points, please sign in. Or choose Pay later, and staff will take your points off at the counter.';
      order.points = { asked: use, approved: null };
    }
    return null;
  }
  // After the order is saved: write the spend line for signed-in customers.
  async function afterPlace(order) {
    if (order.points && order.points.used && order.points.approved) await addPoints(order.phone, -order.points.used, 'spend', { order: order.id, by: 'customer' });
    if (G && order.points && order.points.referral) { const c = people.get().find((y) => y.id === order.customerId); if (c) await G.spentRef(c, order.points.used); }
    if (G) await G.afterPlace(order);
  }
  // Status changes from the counter or admin: points are earned when an order is done, and given back if it is cancelled.
  async function onStatus(o, before, by) {
    if (!o.lines) return;
    if (G) await G.onStatus(o, before, by);
    // Version 17: cash on delivery earns its points when the counter has the rider's cash, not at the door.
    if (o.status === 'done' && before !== 'done' && o.payment && o.payment.cashHeld) { o.pointsWait = true; return; }
    if (o.status === 'done' && before !== 'done' && !o.pointsEarned && pointsOn() && normPhone(o.phone)) {
      const n = earnFor(o);
      if (n > 0) { await addPoints(o.phone, n, 'earn', { order: o.id, by }); o.pointsEarned = n; o.log.push({ at: new Date().toISOString(), by, what: `${n} points added` }); }
    }
    if (o.status === 'cancelled' && before !== 'cancelled') {
      if (B && B.orderCancelled) await B.orderCancelled(o, by); // its waiting bill cannot be paid any more
      if (SP) await SP.onCancel(o, by).catch((e) => console.error(`Wheel cashback ${o.id}: ${e.message}`));
      if (o.pointsEarned) { await addPoints(o.phone, -o.pointsEarned, 'reverse', { order: o.id, by, note: 'Order cancelled' }); o.log.push({ at: new Date().toISOString(), by, what: `${o.pointsEarned} points taken back` }); o.pointsEarned = 0; }
      if (o.points && o.points.used && o.points.approved && !o.points.refunded) {
        await addPoints(o.phone, o.points.used, 'refund', { order: o.id, by, note: 'Order cancelled' });
        o.points.refunded = true;
        o.log.push({ at: new Date().toISOString(), by, what: `${o.points.used} points given back` });
      }
    }
  }

  /* ---------- counter and admin: points ---------- */
  // Staff approve (or refuse) points a guest asked to use at checkout.
  app.post('/api/desk/orders/:id/points', desk, json, async (req, res) => {
    const list = orders.get();
    const o = list.find((y) => y.id === req.params.id);
    if (!o) return res.sendStatus(404);
    if (!o.points || !o.points.asked || o.points.approved !== null) return res.status(409).json({ error: o.points && o.points.asked ? `Somebody has already answered this: ${o.points.approved ? 'the points are used' : 'no points are used'}.` : 'This order asks for no points.', code: 'moved' });
    const by = who(req);
    if (req.body.approve) {
      // the paper already says what to pay: points taken off now would make the order cost less than its bill
      if (o.billNo) return bad(res, `The bill ${o.billNo} is already printed. Cancel that bill first, then approve the points and print a new one.`);
      const bal = pointsOf(o.phone).balance;
      const value = Number(L().rupeesPerPoint) || 1;
      const use = Math.min(o.points.asked, bal, Math.floor(o.subtotal / value));
      if (!use) return bad(res, 'This phone number has no points left.');
      o.points = { used: use, value: use * value, approved: true, by, asked: o.points.asked }; // first, so a second tap is refused
      await addPoints(o.phone, -use, 'spend', { order: o.id, by });
      o.total = Math.max(0, o.total - use * value);
      o.log.push({ at: new Date().toISOString(), by, what: `${use} points used (Rs. ${use * value} off)` });
    } else {
      o.points = { asked: o.points.asked, approved: false, by };
      o.log.push({ at: new Date().toISOString(), by, what: 'Points not used' });
    }
    await orders.set(orders.get());
    res.json(o);
  });
  // The points of one phone number, for the counter.
  app.get('/api/desk/points/:phone', desk, (req, res) => {
    const p = normPhone(req.params.phone);
    if (!p) return bad(res, 'Please type a phone number.');
    const acc = people.get().find((c) => c.phone === p);
    res.json({ phone: p, ...pointsView(p), account: acc ? { name: acc.name, phoneVerified: Boolean(acc.phoneVerified), id: acc.id } : null, lines: points.get().filter((l) => l.phone === p).slice(-50).reverse() });
  });
  // Staff confirm that an account's phone number is really the guest's (after calling it or seeing the phone).
  app.post('/api/desk/customers/:id/confirm-phone', desk, async (req, res) => {
    const c = people.get().find((y) => y.id === req.params.id);
    if (!c || !c.phone) return res.sendStatus(404);
    c.phoneVerified = true;
    await people.set(people.get());
    audit(who(req), 'customer-phone-confirmed', c.phone);
    res.json({ ok: true });
  });
  app.get('/api/admin/customers', admin, (req, res) => {
    const list = people.get().map((c) => Object.assign(custPublic(c), { lastLoginAt: c.lastLoginAt || '', points: c.phone ? pointsOf(c.phone).balance : 0 }));
    // Phones with points but no account (guests who gave a number) are listed too.
    const phones = new Set(points.get().map((l) => l.phone));
    for (const c of people.get()) phones.delete(c.phone);
    const guests = [...phones].map((p) => ({ phone: p, points: pointsOf(p).balance })).filter((g) => g.points > 0);
    res.json({ customers: list, guests });
  });
  app.patch('/api/admin/customers/:id', admin, json, async (req, res) => {
    const c = people.get().find((y) => y.id === req.params.id);
    if (!c) return res.sendStatus(404);
    if (req.body.birthday !== undefined) c.birthday = /^\d{2}-\d{2}$/.test(req.body.birthday) ? req.body.birthday : '';
    if (typeof req.body.phoneVerified === 'boolean') c.phoneVerified = req.body.phoneVerified;
    if (req.body.signOut) c.v = (c.v || 0) + 1;
    await people.set(people.get());
    audit('owner', 'customer-changed', c.id);
    res.json(custPublic(c));
  });
  app.delete('/api/admin/customers/:id', admin, async (req, res) => {
    await people.set(people.get().filter((y) => y.id !== req.params.id));
    audit('owner', 'customer-deleted', req.params.id);
    res.json({ ok: true });
  });
  // The owner can add or take away points by hand, always with a reason (it shows in the ledger).
  app.post('/api/admin/points', admin, json, async (req, res) => {
    const p = normPhone(req.body.phone);
    const n = Math.round(Number(req.body.amount) || 0);
    const note = str(req.body.note, 160);
    if (!p || !n) return bad(res, 'Type the phone number and how many points (use a minus for taking away).');
    if (!note) return bad(res, 'Please write a reason. It is kept with the points.');
    if (n < 0 && pointsOf(p).balance + n < 0) return bad(res, 'That would take away more points than the phone has.');
    const line = await addPoints(p, n, 'adjust', { by: 'owner', note });
    res.json({ ok: true, line, ...pointsView(p) });
  });
  app.get('/api/admin/points', admin, (req, res) => res.json(points.get().slice(-500).reverse()));

  /* ---------- table calls: Call staff, Bring the bill, Water please ---------- */
  const CALLS = { staff: 'Call staff', bill: 'Bring the bill', water: 'Water please' };
  app.post('/api/table-call', limit('tablecall', 40, 15 * 60e3), json, async (req, res) => {
    if (!feature('tableButtons')) return bad(res, 'Please ask at the counter.');
    const table = str(req.body.table, 20).replace(/[^\w -]/g, '');
    const kind = CALLS[req.body.kind] ? req.body.kind : '';
    if (!table || !kind) return bad(res, 'Please scan the QR on your table again.');
    const list = calls.get();
    // The same request from the same table within 2 minutes is one call.
    const open = list.find((c) => c.table === table && c.kind === kind && !c.doneAt && Date.now() - Date.parse(c.at) < 120e3);
    if (open) return res.json({ ok: true, id: open.id, again: true });
    const call = { id: rid('call'), at: new Date().toISOString(), table, kind, label: CALLS[kind], doneAt: '', by: '' };
    await calls.set([call, ...list].slice(0, 300));
    if (x.onTableCall) x.onTableCall(call);
    res.json({ ok: true, id: call.id });
  });
  app.get('/api/table-call/:id', limit('callstatus', 300, 15 * 60e3), (req, res) => {
    const c = calls.get().find((y) => y.id === req.params.id);
    if (!c) return res.sendStatus(404);
    res.json({ id: c.id, done: Boolean(c.doneAt), label: c.label });
  });
  app.get('/api/desk/calls', desk, (req, res) => res.json(calls.get().filter((c) => !c.doneAt && Date.now() - Date.parse(c.at) < 6 * 3600e3)));
  app.post('/api/desk/calls/:id/done', desk, async (req, res) => {
    const list = calls.get();
    const c = list.find((y) => y.id === req.params.id);
    if (!c) return res.sendStatus(404);
    c.doneAt = new Date().toISOString();
    c.by = who(req);
    await calls.set(list);
    res.json({ ok: true });
  });

  /* ---------- sold out today ---------- */
  const soldOutIds = () => { const s = soldout.get(); return feature('soldOut') && s.date === nepalDate() ? s.ids : []; };
  app.get('/api/desk/menu', desk, (req, res) => {
    const out = new Set(soldOutIds());
    res.json((content.get().menu.categories || []).filter((g) => !g.hidden).map((g) => ({ id: g.id, name: g.name, items: (g.items || []).filter((it) => !it.hidden).map((it) => ({ id: it.id, name: it.name, out: out.has(it.id), off: it.available === false })) })));
  });
  // Sold out comes back by itself the next morning (it only counts for today's Nepal date).
  app.post('/api/desk/soldout', desk, json, async (req, res) => {
    const id = str(req.body.itemId, 120);
    const s = soldout.get();
    const ids = s.date === nepalDate() ? s.ids.slice() : [];
    const at = ids.indexOf(id);
    if (req.body.out && at < 0) ids.push(id);
    if (!req.body.out && at >= 0) ids.splice(at, 1);
    await soldout.set({ date: nepalDate(), ids });
    audit(who(req), req.body.out ? 'sold-out' : 'back-in', id);
    res.json({ ok: true, ids });
  });

  /* ---------- sales summary (owner) ---------- */
  let B = null; // the bills (server/billing.js), given by server.js
  let appLink = null; // counts /app (server/welcome.js)
  app.get('/api/admin/summary', admin, (req, res) => {
    const day = (iso) => new Date(Date.parse(iso) + NP_OFFSET).toISOString().slice(0, 10);
    const today = nepalDate();
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : today;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today;
    const sum = (arr, f) => arr.reduce((s, o) => s + Number(f(o) || 0), 0);
    const inside = (d) => d >= from && d <= to;
    /* Version 25 (23 Dec 2026): the page counted only website and app orders, so almost every sale (the bills made at
     * the counter) was missing. A sale is now a paid bill, on the day it was paid (as in Billing > Bills and the 8 PM
     * email), or a website / app order that has no counted bill yet. Nothing is counted twice. */
    const all = orders.get();
    const byId = new Map(all.map((o) => [o.id, o]));
    const bills = B ? B.book.get().bills : [];
    const good = bills.filter((b) => B.counts(b));
    const billed = new Set(good.map((b) => b.orderId).filter(Boolean));
    const label = (l) => `${l.name}${l.label ? ` (${l.label})` : ''}`;
    const sales = [];
    for (const b of good) {
      const d = B.payDay(b);
      if (!inside(d)) continue;
      const o = b.orderId ? byId.get(b.orderId) : null;
      const lines = (b.lines || []).filter((l) => l.name !== 'Delivery charge');
      sales.push({ at: b.paidAt || b.at, day: d, total: Number(b.total) || 0, paid: true, type: b.delivery ? 'delivery' : o ? o.type : b.table ? 'dinein' : 'pickup', source: o ? (o.source || 'web') : 'counter', payment: String(b.payment || 'Other'), lines });
    }
    for (const o of all) {
      const d = day(PAID.saleAt(o)); // the day it was paid, as in Billing and Money; while not paid, the day it was placed
      if (!inside(d) || !PAID.sold(o) || billed.has(o.id)) continue;
      sales.push({ at: PAID.saleAt(o), day: d, total: Number(o.total) || 0, paid: Boolean(o.paid), type: o.type, source: o.source || 'web', payment: !o.paid ? 'Not paid yet' : PAID.label(PAID.way(o), B ? B.SETUP().payments : []), lines: o.lines || [] });
    }
    const items = new Map();
    for (const v of sales) for (const l of v.lines) {
      const k = label(l);
      const it = items.get(k) || { name: k, qty: 0, total: 0 };
      it.qty += Number(l.qty) || 0; it.total += (Number(l.qty) || 0) * (Number(l.price) || 0);
      items.set(k, it);
    }
    const hours = Array.from({ length: 24 }, () => 0);
    const hourTotals = hours.slice(); // money by hour, for the sales curve in the iPad app
    for (const v of sales) { const h = Number(new Date(Date.parse(v.at) + NP_OFFSET).toISOString().slice(11, 13)); hours[h] += 1; hourTotals[h] += v.total; }
    const days = {};
    for (const v of sales) { days[v.day] = days[v.day] || { orders: 0, total: 0 }; days[v.day].orders += 1; days[v.day].total += v.total; }
    const byPayment = {};
    for (const v of sales) byPayment[v.payment] = (byPayment[v.payment] || 0) + v.total;
    const cancelled = all.filter((o) => o.status === 'cancelled' && inside(day(o.createdAt))).length
      + bills.filter((b) => b.cancelled && !b.cancelled.replacedBy && !(byId.get(b.orderId) && byId.get(b.orderId).status === 'cancelled') && inside(day(b.at))).length;
    const group = (f) => ({ orders: sales.filter(f).length, total: sum(sales.filter(f), (v) => v.total) });
    const pts = points.get().filter((l) => inside(day(l.at)));
    const phones = new Set(points.get().map((l) => l.phone));
    let owed = 0;
    for (const p of phones) owed += pointsOf(p).balance;
    const total = sum(sales, (v) => v.total);
    res.json({
      from, to, orders: sales.length, cancelled,
      total, paid: sum(sales.filter((v) => v.paid), (v) => v.total), average: sales.length ? Math.round(total / sales.length) : 0,
      byType: ['dinein', 'pickup', 'delivery'].map((t) => Object.assign({ type: t }, group((v) => v.type === t))),
      bySource: ['counter', 'web', 'app', 'phone'].map((s) => Object.assign({ source: s }, group((v) => v.source === s))),
      byPayment: Object.entries(byPayment).map(([payment, t]) => ({ payment, total: t })).sort((x1, x2) => x2.total - x1.total),
      best: [...items.values()].sort((a, b) => b.qty - a.qty || b.total - a.total).slice(0, 12),
      hours, hourTotals, days,
      points: { earned: sum(pts.filter((l) => l.kind === 'earn' || l.kind === 'birthday'), (l) => l.amount), spent: -sum(pts.filter((l) => l.kind === 'spend'), (l) => l.amount), owed, value: owed * (Number(L().rupeesPerPoint) || 1) },
      customers: people.get().length,
      bookings: bookings.get().filter((b) => inside(day(b.createdAt))).length,
    });
  });

  /* ---------- birthday points (once a year, on the birthday, for accounts with a confirmed phone) ---------- */
  async function birthdays() {
    const n = Number(L().birthdayPoints) || 0;
    if (!pointsOn() || n <= 0) return;
    const today = nepalDate();
    const md = today.slice(5);
    const year = today.slice(0, 4);
    const list = people.get();
    let touched = false;
    for (const c of list) {
      if (c.birthday !== md || !c.phone || !c.phoneVerified || c.birthdayGiven === year) continue;
      await addPoints(c.phone, n, 'birthday', { by: 'birthday', note: `Happy birthday ${year}`, exp: new Date(Date.now() + Math.max(1, Number(L().birthdayDays) || 7) * 864e5).toISOString() });
      c.birthdayGiven = year;
      touched = true;
    }
    if (touched) await people.set(people.get());
  }

  /* ---------- automatic daily backup ----------
   * Every night: a backup of the website text and every record (orders, bookings, reviews, messages, accounts
   * without passwords, points) is kept on the server (one month) and, once a week on Sundays, when BACKUP_EMAIL
   * (or NOTIFY_EMAIL) and RESEND_API_KEY are set, emailed so a copy lives outside Railway. Photos are not in it (too large for email);
   * the manual full backup in admin has them. */
  const safePeople = () => people.get().map((c) => { const o = Object.assign({}, c); delete o.salt; delete o.hash; return o; });
  // 13 Dec 2026: server.js gives the whole backup (every part's records, no photos) through useBackup; the list
  // below is only used until then.
  let wholeBackup = null;
  function dataBackup(opts) {
    if (wholeBackup) return wholeBackup(Object.assign({ light: true }, opts || {}));
    const zip = new AdmZip();
    zip.addFile('manifest.json', Buffer.from(JSON.stringify({ kind: 'pick-me-backup', format: 1, createdAt: new Date().toISOString(), full: true, auto: true, noPhotos: true, cafe: content.get().brand.name }, null, 1)));
    zip.addFile('content.json', Buffer.from(JSON.stringify(content.get(), null, 1)));
    for (const [name, store] of Object.entries({ orders, bookings, reviews, messages })) zip.addFile(`${name}.json`, Buffer.from(JSON.stringify(store.get(), null, 1)));
    zip.addFile('customers.json', Buffer.from(JSON.stringify(safePeople(), null, 1)));
    zip.addFile('points.json', Buffer.from(JSON.stringify(points.get(), null, 1)));
    return zip.toBuffer();
  }
  const autoList = () => fs.readdirSync(AUTO).filter((f) => /^auto-\d{4}-\d{2}-\d{2}\.zip$/.test(f)).sort().reverse();
  // Deletes automatic backups older than 31 days (by the Nepal date in the file name).
  function pruneAuto() {
    const cut = new Date(Date.now() + NP_OFFSET - 31 * 864e5).toISOString().slice(0, 10);
    for (const f of autoList()) if (f.slice(5, 15) < cut) fs.unlink(path.join(AUTO, f), () => {});
  }
  async function nightly(force) {
    const day = nepalDate();
    const file = `auto-${day}.zip`;
    if (!force && fs.existsSync(path.join(AUTO, file))) return null;
    const buf = dataBackup();
    await fs.promises.writeFile(path.join(AUTO, file), buf, { mode: 0o600 });
    // Sundays (13 Dec 2026): the emailed copy also carries the photos when the whole backup fits in an email
    // (Resend takes up to 40 MB; 30 MB is kept as the limit), so a copy of the pictures lives outside Railway too.
    // Owner, 13 Dec 2026: the backup is made every night and kept on the server only; it is emailed (to Arpana)
    // once a week, on Sundays, or when "Make one now" is pressed. Backups older than a month are deleted.
    const sunday = new Date(Date.now() + NP_OFFSET).getUTCDay() === 0;
    const send = sunday || Boolean(force);
    let mail = buf;
    let photos = '';
    if (send && wholeBackup) {
      try { const big = wholeBackup.mail(30 * 1024 * 1024, buf.length); if (big) { mail = big.buf; photos = big.photos; } else if (x.ownerNotice) x.ownerNotice('The weekly backup has no photos', 'The website\'s photos are now too large for an email. Download a full backup: Admin > History and backup.', 'history'); } catch (e) { console.error('Weekly backup with photos failed:', e.message); }
    }
    pruneAuto();
    const to = process.env.BACKUP_EMAIL || process.env.NOTIFY_EMAIL;
    let emailed = false;
    if (send && process.env.RESEND_API_KEY && to) {
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'Pick Me Cafe <onboarding@resend.dev>', to: to.split(',').map((s) => s.trim()),
            subject: `Pick Me Cafe weekly backup ${day}`,
            text: `The weekly backup of the website and every record (orders, bookings, accounts, points, bills, cash, expenses, supplies, Fonepay payments, letters) is attached${photos === 'all' ? ', with the photos' : photos ? ', with the photos of the website (payment screenshots, scanned letters and studio pictures were too large for an email: they are in a full backup)' : ' (without the photos: with them it was too large for an email)'}.\nPhotos of supplier bills are never in this email. Download them in the iPad app under Supplier bills.\nKeep this email. To use it: Admin > History and backup > Restore a backup.`,
            attachments: [{ filename: `pick-me-backup-${day}${photos ? '-with-photos' : ''}.zip`, content: mail.toString('base64') }],
          }),
        });
        emailed = r.ok;
        if (!r.ok) console.error('Backup email failed:', r.status, await r.text().catch(() => ''));
      } catch (e) { console.error('Backup email failed:', e.message); }
    }
    const m = x.meta.get();
    m.lastAutoBackup = { at: new Date().toISOString(), file, bytes: buf.length, emailed };
    await x.meta.set(m);
    audit('server', emailed ? 'auto-backup-emailed' : 'auto-backup-saved', file);
    return m.lastAutoBackup;
  }
  app.get('/api/admin/auto-backups', admin, (req, res) => res.json({ last: x.meta.get().lastAutoBackup || null, files: autoList().map((f) => ({ file: f, bytes: fs.statSync(path.join(AUTO, f)).size })), email: Boolean(process.env.RESEND_API_KEY && (process.env.BACKUP_EMAIL || process.env.NOTIFY_EMAIL)) }));
  app.get('/api/admin/auto-backups/:file', admin, (req, res) => {
    if (!/^auto-\d{4}-\d{2}-\d{2}\.zip$/.test(req.params.file)) return res.sendStatus(404);
    res.download(path.join(AUTO, req.params.file), `pick-me-${req.params.file}`, (e) => { if (e && !res.headersSent) res.sendStatus(404); });
  });
  app.post('/api/admin/auto-backups/now', admin, async (req, res) => { try { res.json(await nightly(true)); } catch (e) { bad(res, e.message); } });

  // Runs every 10 minutes: birthday points, and the nightly backup after 11 PM Nepal time.
  async function tick() {
    try {
      await birthdays();
      const hh = new Date(Date.now() + NP_OFFSET).getUTCHours();
      if (hh >= 23) await nightly(false);
    } catch (e) { console.error('Scheduled job failed:', e.message); }
  }
  setTimeout(tick, 20e3).unref();
  setInterval(tick, 10 * 60e3).unref();

  /* ---------- "get the app": one link for the QR that sends iPhones to the App Store and Android to Google Play ---------- */
  app.get(['/app', '/app/'], (req, res) => {
    const a = content.get().appCard || {};
    const ua = String(req.get('user-agent') || '');
    const ok = (u) => (/^https:\/\//.test(u || '') ? u : '');
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua));
    const target = ios ? ok(a.appStore) : /Android/i.test(ua) ? ok(a.googlePlay) || ok(a.apk) : '';
    res.set('Cache-Control', 'no-store');
    if (appLink) appLink(req, ios ? 'ios' : /Android/i.test(ua) ? 'android' : 'computer');
    if (target) return res.redirect(302, target);
    // Version 23 (owner, 1 Dec 2026: "make it easy to find in Google"): computers and search engines get a real page
    // about the app, with its store buttons, a QR code and the app's details for Google (MobileApplication).
    const c = content.get();
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const base = `${req.protocol}://${req.get('host')}`;
    const name = (c.brand && c.brand.name) || 'Pick Me Cafe';
    const store = ok(a.appStore);
    const droid = ok(a.googlePlay) || ok(a.apk);
    const ow = c.ordering || {};
    const wayList = [ow.delivery !== false && 'delivery in Hetauda', ow.pickup !== false && 'pickup', ow.dinein !== false && 'your table'].filter(Boolean);
    const wayText = wayList.length > 1 ? `${wayList.slice(0, -1).join(', ')} or ${wayList[wayList.length - 1]}` : wayList[0] || 'whole cakes, ready to pick up';
    const ld = { '@context': 'https://schema.org', '@type': 'MobileApplication', name, operatingSystem: 'iOS, Android', applicationCategory: 'FoodAndDrinkApplication', offers: { '@type': 'Offer', price: '0', priceCurrency: 'NPR' }, ...(store || droid ? { installUrl: [store, droid].filter(Boolean).join(', ') } : {}), ...(store && droid ? { sameAs: [store, droid] } : {}), url: `${base}/app`, publisher: { '@type': 'Organization', name, url: `${base}/` }, description: `Order coffee, cakes and food from ${name} in Hetauda: ${wayText}, track your order, earn points.` };
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} app, Hetauda: order coffee, cakes and delivery</title>
<meta name="description" content="${esc(ld.description)}"><link rel="canonical" href="${esc(base)}/app">
${store ? `<meta name="apple-itunes-app" content="app-id=${esc((/id(\d+)/.exec(store) || [])[1] || '')}">` : ''}
<meta property="og:title" content="${esc(name)} app"><meta property="og:description" content="${esc(ld.description)}"><meta property="og:url" content="${esc(base)}/app">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>body{margin:0;font:16px/1.6 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;background:#FBF6EE;color:#2B2118}main>p>a{color:#8C6A2E;font-weight:600}main{max-width:640px;margin:0 auto;padding:40px 20px}h1{font:600 2rem Georgia,serif;margin:0 0 8px}.btns{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0}.btns a{padding:12px 18px;border-radius:12px;background:#2B2118;color:#fff;text-decoration:none;font-weight:600}.btns a.alt{background:#B8913E}ul{padding-left:20px}.qr{width:160px;height:160px;background:#fff;border-radius:12px;padding:8px}</style></head>
<body><main><h1>The ${esc(name)} app</h1><p>${esc(ld.description)}</p>
<div class="btns">${store ? `<a href="${esc(store)}">Download on the App Store</a>` : ''}${droid ? `<a class="alt" href="${esc(droid)}">${ok(a.googlePlay) ? 'Get it on Google Play' : 'Get it for Android'}</a>` : ''}<a class="alt" href="/">Order on the website</a></div>
<img class="qr" src="/api/app-qr.svg" alt="QR code to get the app"><p>Scan with your phone's camera to get the app.</p>
<h2>What you can do</h2><ul><li>Order for ${esc(wayText)}</li><li>Pre-order whole cakes, with your own picture</li><li>See your order live and chat with the cafe</li><li>Earn Pick Me points on every order</li><li>Book a table</li></ul>
<p><a href="/">${esc(name)}</a> · Sigreni, Hetauda-12, Makawanpur</p></main></body></html>`);
  });
  app.get('/api/app-qr.svg', async (req, res) => {
    const QRCode = require('qrcode');
    res.set('Content-Type', 'image/svg+xml');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(await QRCode.toString(`${req.protocol}://${req.get('host')}/app`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#2B2118', light: '#ffffff' } }));
  });

  /* ---------- backups: accounts and points go into full backups too ---------- */
  function addToBackup(zip) {
    zip.addFile('customers.json', Buffer.from(JSON.stringify(safePeople(), null, 1)));
    zip.addFile('points.json', Buffer.from(JSON.stringify(points.get(), null, 1)));
  }
  // Restoring adds what is missing; nothing that exists is changed. Restored accounts have no password
  // (backups never hold passwords), so their owners choose "Forgot password" once.
  async function restoreFromBackup(read) {
    const out = { customers: 0, points: 0 };
    const cs = read('customers.json');
    if (Array.isArray(cs)) {
      const have = new Set(people.get().map((c) => c.id));
      const add = cs.filter((c) => c && c.id && !have.has(c.id)).map((c) => { const o = Object.assign({}, c); delete o.salt; delete o.hash; return o; });
      if (add.length) { await people.set(people.get().concat(add)); out.customers = add.length; }
    }
    const ps = read('points.json');
    if (Array.isArray(ps)) {
      const have = new Set(points.get().map((l) => l.id));
      const add = ps.filter((l) => l && l.id && l.phone && !have.has(l.id));
      if (add.length) { await points.set(points.get().concat(add).sort((a, b) => String(a.at).localeCompare(String(b.at)))); out.points = add.length; }
    }
    return out;
  }

  async function onCashReceived(o, by) {
    if (!o.pointsWait) return;
    delete o.pointsWait;
    if (o.pointsEarned || !pointsOn() || !normPhone(o.phone) || o.status !== 'done') return;
    const n = earnFor(o);
    if (n > 0) { await addPoints(o.phone, n, 'earn', { order: o.id, by }); o.pointsEarned = n; (o.log = o.log || []).push({ at: new Date().toISOString(), by, what: `${n} points added (cash received)` }); }
  }
  // Its bill was cancelled and the money went back: the points of it too, until it is paid again.
  async function onMoneyBack(o, by) {
    if (!o.pointsEarned) return;
    await addPoints(o.phone, -o.pointsEarned, 'reverse', { order: o.id, by, note: 'Money given back' });
    (o.log = o.log || []).push({ at: new Date().toISOString(), by, what: `${o.pointsEarned} points taken back` });
    o.pointsEarned = 0; o.pointsWait = true;
  }
  // A paid order kept as Pick Me points instead of a refund: 1 point = Rs 1 / rupeesPerPoint.
  async function creditOrder(o, by) {
    if (!pointsOn()) return 'Pick Me points are switched off.';
    if (!normPhone(o.phone)) return 'This order has no phone number for points.';
    const n = Math.floor(Number(o.total) / (Number(L().rupeesPerPoint) || 1));
    if (n > 0) await addPoints(o.phone, n, 'adjust', { order: o.id, by, note: `Kept as points: ${o.id} not delivered / cancelled` });
    return '';
  }
  return { useBills: (b) => { B = b; }, onAppLink: (f) => { appLink = f; }, onCashReceived, onMoneyBack, creditOrder, useGrow: (g) => { G = g; }, useSpin: (sp) => { SP = sp; }, useBackup: (f) => { wholeBackup = f; }, orderSms, people, onPlace, afterPlace, onStatus, soldOutIds, readCust, addToBackup, restoreFromBackup, normPhone, pointsOf, addPoints, pointsOn, loyaltyRules: L, smsOn };
};
