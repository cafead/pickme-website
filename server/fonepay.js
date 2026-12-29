'use strict';
/*
 * Fonepay dynamic QR ("Checkout by Fonepay", Nabil Bank; owner 9 Dec 2026: "put the fonepay api in website, customer
 * app and staff app"; live login received 9 Dec 2026). Rules taken from Fonepay's "Checkout Intent Flow" v1.10 and its
 * Postman collection:
 *   - POST {base}{path}/login with Basic auth (username:password), JSON body { username, password } -> accessToken
 *     (already starts with "Bearer "), expiresIn 3600 s.
 *   - Every call carries `signature` = Base64(SHA256withRSA(the exact request body)), signed with the cafe's PKCS8
 *     private key (made on this server on 3 Dec, DATA_DIR/fonepay-key.json; Fonepay holds the public key). A GET has no
 *     body: the empty string is signed (as the collection does).
 *   - POST {path}/generate-intent-qr { amount, billId, terminalId, paymentMode: 'QR', referenceLabel, qrType: 'INTENT_QR' }
 *     -> qrMessage / qrString (the QR text; also the bank-app link's qrPayload), prn, websocketId.
 *   - GET {path}/banks/list (headers mobileNo, paymentMode INTENT) -> bankDetails [{ bankName, bankCode, bankIcon,
 *     packageName, intentScheme }]. Bank-app link: <intentScheme>/?qrPayload=<qr>.
 *   - POST {path}/thirdPartyDynamicQrGetStatus { terminalId, referenceLabel } -> paymentStatus success | pending | failed,
 *     requestedAmount, totalTransactionAmount, fonepayTraceId.
 *
 * Money rules (claude/pick-me-fonepay-build-plan.md):
 *   - Nothing is marked paid on a phone's or browser's word. Only this server's own status call, with the amount
 *     matching, marks a payment paid. Every payment has its own reference, used once.
 *   - Records in fonepay-payments.json (in full backups), never deleted.
 *   - A QR is valid 10 minutes. While someone is on the pay screen the server asks Fonepay every 3 s, otherwise every
 *     30 s; at expiry once more; after that every 2 minutes for an hour (a late payment is caught and the owner told).
 *   - Secrets (password, token, private key) are never logged or sent to a browser.
 *   - Switches: content.features.fonepayCheckout (customers; the owner's login sees it anyway) and billing set-up
 *     `fonepayQr` (counter and rider). Off, or Fonepay not answering: everything works as before (printed QR).
 *
 * Railway variables: FONEPAY_USERNAME, FONEPAY_PASSWORD, FONEPAY_TERMINAL_ID, FONEPAY_BASE_URL
 * (live: https://thirdparty-merchantapi.fonepay.com), optional FONEPAY_PATH (/api/merchant/third-party/v2).
 */
const crypto = require('crypto');
const QRCode = require('qrcode');

module.exports = function fonepay(x) {
  const { app, Store, json, str, bad, limit, orders, allow, audit, who, privateKey } = x;
  const book = new Store('fonepay-payments.json', { rows: [] });
  const now = () => new Date().toISOString();
  const ms = (iso) => Date.parse(iso) || 0;
  const env = () => ({
    user: String(process.env.FONEPAY_USERNAME || '').trim(),
    pass: String(process.env.FONEPAY_PASSWORD || ''),
    terminal: String(process.env.FONEPAY_TERMINAL_ID || '').trim(),
    base: String(process.env.FONEPAY_BASE_URL || 'https://thirdparty-merchantapi.fonepay.com').trim().replace(/\/+$/, ''),
    path: String(process.env.FONEPAY_PATH || '/api/merchant/third-party/v2').trim().replace(/\/+$/, ''),
  });
  const ready = () => { const e = env(); return Boolean(e.user && e.pass && e.terminal && privateKey()); };
  const QR_MS = 10 * 60e3;
  // Live Fonepay answers a new QR with 202 Accepted (9 Dec 2026), not 200: any 2xx is a good answer.
  const ok2xx = (s) => s >= 200 && s < 300;
  const money = (n) => Math.round(Number(String(n == null ? '' : n).replace(/,/g, '')) * 100) / 100;

  /* ---------- talking to Fonepay ---------- */
  const sign = (body) => crypto.createSign('RSA-SHA256').update(Buffer.from(String(body), 'utf8')).sign(privateKey(), 'base64');
  let tok = null; // { value: 'Bearer …', exp }
  let logging = null;
  // A short line for the log and the owner: Fonepay's own message, never a secret.
  const why = (status, out) => `${status} ${String((out && (typeof out.message === 'string' ? out.message : JSON.stringify(out.message || out))) || '').slice(0, 160)}`;
  async function raw(method, path, body, headers, timeout = 8000) {
    const e = env();
    const text = body === undefined ? '' : JSON.stringify(body);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(e.base + e.path + path, { method, signal: ctl.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', signature: sign(text), ...headers }, body: method === 'GET' ? undefined : text });
      const out = await r.json().catch(() => ({}));
      return { status: r.status, out };
    } finally { clearTimeout(t); }
  }
  async function login() {
    if (tok && tok.exp > Date.now() + 5 * 60e3) return tok.value;
    if (logging) return logging;
    logging = (async () => {
      const e = env();
      const r = await raw('POST', '/login', { username: e.user, password: e.pass }, { Authorization: `Basic ${Buffer.from(`${e.user}:${e.pass}`, 'utf8').toString('base64')}` });
      if (!ok2xx(r.status) || !r.out.accessToken) { const err = new Error(`Fonepay login refused: ${why(r.status, r.out)}`); err.fonepay = true; throw err; }
      const v = String(r.out.accessToken);
      tok = { value: /^bearer\s/i.test(v) ? v : `Bearer ${v}`, exp: Date.now() + (Number(r.out.expiresIn) || 3600) * 1000 };
      return tok.value;
    })();
    try { return await logging; } finally { logging = null; }
  }
  // One call with the login token; a network error is tried once more, a 401 logs in again once.
  async function call(method, path, body, headers) {
    let again = true;
    for (;;) {
      try {
        const r = await raw(method, path, body, { Authorization: await login(), ...(headers || {}) });
        if (r.status === 401 && again) { tok = null; again = false; continue; }
        return r;
      } catch (e) {
        // No answer for 8 seconds: a second try would only make the customer wait 16.
        if (e.fonepay || !again || e.name === 'AbortError') throw e;
        again = false;
      }
    }
  }
  async function makeQr(amount, billId, ref) {
    const e = env();
    const r = await call('POST', '/generate-intent-qr', { amount: money(amount), billId: String(billId).slice(0, 40), terminalId: e.terminal, paymentMode: 'QR', referenceLabel: ref, qrType: 'INTENT_QR' });
    const qr = r.out && (r.out.qrMessage || r.out.qrString);
    if (!ok2xx(r.status) || !qr) { const err = new Error(`Fonepay QR refused: ${why(r.status, r.out)}`); err.fonepay = true; throw err; }
    return { qr: String(qr), prn: String(r.out.prn || ref), ws: String(r.out.websocketId || '') };
  }
  async function askStatus(ref) {
    const r = await call('POST', '/thirdPartyDynamicQrGetStatus', { terminalId: env().terminal, referenceLabel: ref });
    if (!ok2xx(r.status)) { const err = new Error(`Fonepay status refused: ${why(r.status, r.out)}`); err.fonepay = true; throw err; }
    return r.out || {};
  }
  let bankCache = { at: 0, rows: [] };

  /* ---------- is Fonepay answering? (29 Dec 2026) ----------
   * From 24 Dec 2026 Fonepay's address stopped answering this server (the connection itself never opened). Customers
   * waited 16 seconds for an error. Now the server checks by itself: every 10 minutes while all is well, every 2
   * minutes while it is not. While Fonepay does not answer, "QR with the amount" is not offered (`available`): the
   * website and the app then show the cafe's printed Fonepay QR, and the counter goes to it at once. It comes back by
   * itself. After 10 minutes without an answer the owner is told once, and once more when it works again. */
  const health = { up: null, at: 0, downAt: 0, error: '', told: false, refused: false };
  const answered = () => {
    if (health.up === false) console.log('Fonepay answers again');
    if (health.told && x.ownerNote) x.ownerNote('Fonepay works again', 'The QR with the amount is offered again to customers and at the counter.', { kind: 'fonepay', id: 'health' });
    Object.assign(health, { up: true, at: Date.now(), downAt: 0, error: '', told: false, refused: false });
  };
  const silent = (e) => {
    if (health.up !== false) { health.downAt = Date.now(); console.error(`Fonepay does not answer: ${e.message}`); }
    Object.assign(health, { up: false, at: Date.now(), error: String(e.message).slice(0, 160), refused: Boolean(e.fonepay) });
    if (!health.told && Date.now() - health.downAt > 10 * 60e3) {
      health.told = true;
      if (x.ownerNote) x.ownerNote('Fonepay is not answering', `The QR with the amount cannot be made right now (${health.error}). Customers and staff see the printed Fonepay QR instead. The website keeps trying by itself.`, { kind: 'fonepay', id: 'health' });
    }
  };
  const isUp = () => health.up !== false;
  let probing = false;
  async function probe() {
    if (!ready() || probing) return;
    // A refused login (wrong password) is tried again only every 30 minutes, so that the account is not locked.
    const every = isUp() ? 10 * 60e3 : health.refused ? 30 * 60e3 : Number(process.env.FONEPAY_RETRY_MS) || 2 * 60e3; // the variable is for tests
    if (health.at && Date.now() - health.at < every) return;
    probing = true;
    try {
      const token = await login();
      const r = await raw('GET', '/banks/list', undefined, { Authorization: token, paymentMode: 'INTENT' });
      if (r.status === 401) tok = null;
      if (r.status >= 500) throw new Error(`Fonepay answered ${r.status}`);
      answered();
    } catch (e) { silent(e); } finally { probing = false; }
  }
  if (process.env.TEAM_CLOCK !== 'off') { setTimeout(() => probe(), 2e3).unref(); setInterval(() => probe(), Math.min(20e3, Number(process.env.FONEPAY_RETRY_MS) || 20e3)).unref(); }
  async function banks(mobile) {
    if (Date.now() - bankCache.at < 6 * 3600e3 && bankCache.rows.length) return bankCache.rows;
    // The full list for everyone (9 Dec 2026: with the customer's mobile number Fonepay answered an empty list, so the
    // pay screen showed no bank apps). One list, cached for 6 hours.
    void mobile;
    const r = await call('GET', '/banks/list', undefined, { paymentMode: 'INTENT' });
    const list = (r.out && Array.isArray(r.out.bankDetails) ? r.out.bankDetails : []).map((b) => ({ name: str(b.bankName, 60), code: str(b.bankCode, 20), icon: /^https:\/\//.test(b.bankIcon || '') ? String(b.bankIcon).slice(0, 300) : '', pkg: str(b.packageName, 120), scheme: str(b.intentScheme, 80) })).filter((b) => b.name && b.scheme);
    if (!ok2xx(r.status)) { const err = new Error(`Fonepay bank list refused: ${why(r.status, r.out)}`); err.fonepay = true; throw err; }
    if (!list.length) console.error(`Fonepay bank list came back empty (${r.status})`);
    else bankCache = { at: Date.now(), rows: list };
    return list;
  }

  /* ---------- the payments ---------- */
  // Our reference: letters and digits only, at most 30 (Fonepay's rule), never reused.
  const newRef = () => `PM${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const find = (ref) => book.get().rows.find((p) => p.ref === ref);
  async function save(p) {
    const d = book.get();
    const i = d.rows.findIndex((r) => r.ref === p.ref);
    if (i >= 0) d.rows[i] = p; else d.rows.push(p);
    d.rows = d.rows.slice(-20000);
    await book.set(d);
  }
  // What a page or phone may see: never the bank's raw answer.
  const view = (p) => ({ ref: p.ref, amount: p.amount, status: p.status, for: p.for, orderId: p.orderId || '', expiresAt: p.expiresAt, paidAt: p.paidAt || '', trace: p.trace || '', qr: p.qr, qrPng: `/api/pay/fonepay/${p.ref}/qr.png`, late: Boolean(p.late), used: Boolean(p.used) });
  async function start({ amount, purpose, orderId, billId, by, note }) {
    if (!ready()) { const e = new Error('Fonepay is not set up yet. Use the printed QR.'); e.code = 'off'; throw e; }
    const a = money(amount);
    if (!(a >= 1 && a <= 9999999)) { const e = new Error('The amount must be between Rs 1 and Rs 9,999,999.'); e.code = 'amount'; throw e; }
    // Known to be silent: say so at once instead of making the customer wait.
    if (!isUp()) { const e = new Error(`Fonepay is not answering (${health.error})`); e.code = 'down'; throw e; }
    const ref = newRef();
    let made;
    try { made = await makeQr(a, billId || orderId || ref, ref); answered(); } catch (e) {
      // A connection that does not open (not a refusal of this one QR) means Fonepay is silent for everyone.
      if (!e.fonepay) silent(e);
      throw e;
    }
    const p = { ref, prn: made.prn, for: purpose, orderId: orderId || '', billId: billId || '', amount: a, qr: made.qr, status: 'waiting', createdAt: now(), expiresAt: new Date(Date.now() + QR_MS).toISOString(), by: by || '', note: note || '', checks: 0, lookAt: Date.now() };
    await save(p);
    audit(by || 'public', 'fonepay-qr', `${ref} ${purpose} Rs ${a}${orderId ? ` ${orderId}` : ''}`);
    return p;
  }
  // Asks Fonepay about one payment. Paid only when Fonepay says success AND the amount is ours.
  const busy = new Set();
  async function check(p) {
    if (!p || busy.has(p.ref) || !['waiting', 'expired', 'cancelled'].includes(p.status)) return p;
    busy.add(p.ref);
    try {
      const s = await askStatus(p.ref);
      const fresh = find(p.ref) || p;
      // Someone else (the owner by hand, another check) settled it meanwhile: keep that.
      if (!['waiting', 'expired', 'cancelled'].includes(fresh.status)) return fresh;
      fresh.checks = (fresh.checks || 0) + 1;
      fresh.checkedAt = now();
      const st = String(s.paymentStatus || '').toLowerCase();
      if (st === 'success') {
        const asked = money(s.requestedAmount);
        const paid = money(s.totalTransactionAmount || s.requestedAmount);
        const prn = String(s.prn || fresh.ref);
        // An answer without usable amounts is never "paid" (NaN would pass every comparison).
        if (!Number.isFinite(asked) || !Number.isFinite(paid) || (prn !== fresh.ref && prn !== fresh.prn) || Math.abs(asked - fresh.amount) > 0.009 || paid + 0.009 < fresh.amount) {
          fresh.status = 'mismatch';
          fresh.problem = `Fonepay said success for Rs ${paid} (asked Rs ${asked}, reference ${prn.slice(0, 30)}); expected Rs ${fresh.amount}`;
          await save(fresh);
          console.error(`Fonepay ${fresh.ref}: amount or reference does not match`);
          if (x.ownerNote) x.ownerNote(`Fonepay payment needs a look (${fresh.ref})`, `${fresh.problem}. It was NOT marked paid.`, { kind: 'fonepay', id: fresh.ref });
          return fresh;
        }
        const was = fresh.status;
        fresh.status = 'paid';
        fresh.paidAt = now();
        fresh.trace = String(s.fonepayTraceId || '').slice(0, 30);
        fresh.paidAmount = paid;
        if (was !== 'waiting' || Date.now() > ms(fresh.expiresAt) + 60e3) fresh.late = true;
        await save(fresh);
        console.log(`Fonepay ${fresh.ref}: paid Rs ${fresh.amount} (${fresh.for}${fresh.orderId ? ` ${fresh.orderId}` : ''})${fresh.late ? ' LATE' : ''}`);
        if (fresh.for === 'order') await commitDraft(fresh, { paid: true }).catch((e) => console.error(`Fonepay commit ${fresh.orderId}: ${e.message}`));
        await Promise.resolve(x.onPaid ? x.onPaid(fresh) : null).catch((e) => console.error('Fonepay after payment:', e.message));
        return fresh;
      }
      if (st === 'failed') { fresh.status = 'failed'; fresh.failedMsg = str(s.paymentMessage, 120); }
      await save(fresh);
      return fresh;
    } catch (e) {
      console.error(`Fonepay status ${p.ref}: ${e.message}`);
      // Fonepay down or refusing: wait before asking again (the clock and the status route both respect checkedAt).
      const fresh = find(p.ref);
      if (fresh) { fresh.checkedAt = new Date(Date.now() + 20e3).toISOString(); fresh.lastError = String(e.message).slice(0, 160); await save(fresh).catch(() => {}); }
      return fresh || p;
    } finally { busy.delete(p.ref); }
  }
  // The clock: who is asked about, and how often.
  let ticking = false;
  async function tick() {
    if (!ready() || ticking) return;
    ticking = true;
    try { await tickOnce(); } finally { ticking = false; }
  }
  async function tickOnce() {
    const t = Date.now();
    // A paid order payment whose order was not made (a commit that lost a race): make it now.
    for (const p of book.get().rows.filter((r) => r.for === 'order' && r.status === 'paid' && !r.committed && !r.extraNoted && r.draft)) {
      await commitDraft(p, { paid: true }).catch((e) => console.error(`Fonepay commit ${p.orderId}: ${e.message}`));
    }
    const rows = book.get().rows.filter((p) => ['waiting', 'expired', 'cancelled'].includes(p.status) && t - ms(p.createdAt) < 75 * 60e3);
    for (const p of rows) {
      const exp = ms(p.expiresAt);
      const watched = t - (p.lookAt || 0) < 60e3;
      const every = p.status === 'waiting' ? (watched ? 3e3 : 30e3) : 120e3;
      if (t - ms(p.checkedAt) < every) continue;
      const after = await check(p);
      if (after.status === 'waiting' && t > exp + 30e3) { after.status = 'expired'; await save(after); if (x.onExpired) await Promise.resolve(x.onExpired(after)).catch(() => {}); }
    }
  }
  if (process.env.TEAM_CLOCK !== 'off') setInterval(() => tick().catch((e) => console.error('Fonepay clock:', e.message)), 3e3).unref();

  // A bill, a settled bill or a rider's collection uses a paid payment once, for the same amount.
  // A counter payment (bill, settle, counter amount) pays only a counter bill; a rider's QR only its own delivery;
  // a customer's online order payment is never used again.
  const COUNTER = ['bill', 'settle', 'counter'];
  async function use(ref, kind, id, amount) {
    const p = find(String(ref || ''));
    if (!p) return { error: 'That Fonepay payment was not found.' };
    if (p.status !== 'paid' && !p.manual) return { error: 'Fonepay has not confirmed this payment yet.' };
    if (kind === 'rider' ? !(p.for === 'rider' && p.orderId === id) : !(COUNTER.includes(kind) && COUNTER.includes(p.for))) return { error: 'This Fonepay payment was made for something else.' };
    if (!id) return { error: 'This bill has no reference. Please try again.' };
    if (p.used && !(p.used.kind === kind && p.used.id === id)) return { error: 'This Fonepay payment is already used for another bill.' };
    const due = kind === 'rider' ? x.dueOf(x.orderById(id) || { total: amount }) : amount;
    if (Math.abs(money(due) - p.amount) > 0.009) return { error: `This Fonepay payment was for Rs ${p.amount}, not Rs ${money(due)}.` };
    p.used = { kind, id: String(id), at: now() };
    await save(p);
    return { p };
  }

  /* ---------- routes ----------
   * "Fonepay is not answering" goes out as 424, never 502: Cloudflare replaces every 502 and 504 of ours with its own
   * page, so the app could only say "Something went wrong (502)". */
  const desk = allow('admin', 'staff');
  const rider = allow('driver', 'admin');
  const counterOn = () => ready() && x.counterOn();
  const customerOn = (req) => ready() && x.customerOn(req);
  app.get('/api/pay/fonepay/available', (req, res) => res.json({ customers: customerOn(req) && isUp(), counter: counterOn() && isUp(), setUp: ready(), up: isUp() }));
  /* Customers. An order paid with Fonepay is NOT an order until Fonepay confirms the money: the checkout's order is
   * kept as a draft inside its payment record, nobody's phone rings, no stock is taken. Paid -> x.commit(draft, {paid})
   * makes it a real, already-paid order (it then rings like any new order). Not paid in 10 minutes -> the customer can
   * make a new QR ("again") or choose to pay at the counter / to the rider instead ("instead" -> committed unpaid). A
   * payment that arrives after that is still caught by the clock and makes the order (owner told: late). */
  const committing = new Map(); // order id -> promise of the commit running now
  async function commitDraft(p, how) {
    const id = p.draft && p.draft.id;
    if (!id) return null;
    // One commit of an order at a time; a second one waits for the first, then sees the order made.
    while (committing.has(id)) await committing.get(id).catch(() => {});
    let release;
    committing.set(id, new Promise((r) => { release = r; }));
    try {
      const done = x.orderExists(id);
      const fresh = find(p.ref) || p;
      if (done) {
        // The order is already made (paid on another QR, or switched to pay later and THEN paid here): tell the owner.
        if (how.paid && !fresh.extraNoted) {
          fresh.extraNoted = now(); fresh.used = fresh.used || { kind: 'order-late', id, at: now() }; await save(fresh);
          if (x.ownerNote) x.ownerNote(`Fonepay: check order ${id}`, `Rs ${fresh.amount} was paid with Fonepay (${fresh.ref}) for ${id}, which was already made${x.orderPaid(id) ? ' AND already paid: this is a second payment, give it back or keep it as points' : '; mark it paid'}.`, { kind: 'fonepay', id: fresh.ref });
          await x.markPaidLate(id, fresh).catch(() => {});
        }
        return null;
      }
      const order = JSON.parse(JSON.stringify(p.draft));
      if (how.paid) {
        order.paid = true;
        order.paidAt = fresh.paidAt || now();
        order.payment = { method: 'fonepay', api: true, ref: fresh.ref, trace: fresh.trace || '', amount: fresh.amount, proof: '', txn: fresh.trace || '' };
        order.log = [...(order.log || []), { at: now(), by: 'fonepay', what: `Paid Rs ${fresh.amount} with Fonepay (checked with Fonepay${fresh.trace ? `, trace ${fresh.trace}` : ''})${fresh.late ? ', late' : ''}` }];
      } else {
        order.payment = { method: how.instead, proof: '', txn: '', ...(how.change ? { change: how.change } : {}), triedFonepay: fresh.ref };
        order.log = [...(order.log || []), { at: now(), by: 'customer', what: `Fonepay not paid; chose ${how.instead === 'cod' ? 'pay on delivery' : 'pay later'}` }];
      }
      await x.commit(order);
      fresh.committed = now();
      if (how.paid) fresh.used = { kind: 'order', id, at: now() };
      await save(fresh);
      if (how.paid && fresh.late && x.ownerNote) x.ownerNote(`Late Fonepay payment: ${id}`, `The customer paid Rs ${fresh.amount} after the QR had run out. The order was made now: check it is still wanted.`, { kind: 'fonepay', id: fresh.ref });
      return order;
    } finally { committing.delete(id); release(); }
  }
  // Starts the payment of a checkout (called by the order route with the built order, before it is saved).
  async function startDraft(order) {
    const p = await start({ amount: order.total, purpose: 'order', orderId: order.id, billId: order.id, by: `customer:${order.id}` });
    p.draft = order; p.key = order.key;
    await save(p);
    return p;
  }
  const mine = (p, key) => Boolean(p && p.for === 'order' && p.key && key && String(key) === p.key);
  const withBanks = async (p, phone) => { let list = []; try { list = await banks(/^9\d{9}$/.test(phone || '') ? phone : ''); } catch (e) { console.error(e.message); } return { ...view(p), banks: list }; };
  app.post('/api/pay/fonepay/again', limit('fpstart', 300, 15 * 60e3), json, async (req, res) => {
    const old = find(str(req.body && req.body.ref, 40));
    if (!old || !mine(old, req.body.key)) return res.status(404).json({ error: 'That payment was not found.' });
    if (x.orderExists(old.orderId)) return bad(res, 'This order is already made. Open Your orders.');
    if (old.status === 'paid') return res.json(await withBanks(old, old.draft.phone));
    if (old.status === 'waiting' && ms(old.expiresAt) - Date.now() > 60e3) return res.json(await withBanks(old, old.draft.phone));
    try {
      if (old.status === 'waiting') { old.status = 'cancelled'; old.cancelledAt = now(); old.cancelledBy = 'customer (new QR)'; await save(old); }
      const p = await startDraft(old.draft);
      p.lookAt = Date.now(); p.after = old.ref; await save(p);
      res.json(await withBanks(p, old.draft.phone));
    } catch (e) { console.error(`Fonepay again ${old.orderId}: ${e.message}`); res.status(424).json({ error: 'Fonepay is not answering right now. Choose another way to pay, or try again in a minute.', code: 'fonepay' }); }
  });
  app.post('/api/pay/fonepay/instead', limit('fpstart', 300, 15 * 60e3), json, async (req, res) => {
    const p = find(str(req.body && req.body.ref, 40));
    if (!p || !mine(p, req.body.key)) return res.status(404).json({ error: 'That payment was not found.' });
    // One last look: paid after all?
    const after = p.status === 'waiting' || p.status === 'expired' ? await check(p) : p;
    if (after.status === 'paid') { try { await commitDraft(after, { paid: true }); } catch (e) { console.error(`Fonepay commit ${p.orderId}: ${e.message}`); } return res.json({ ...view(after), committed: x.orderExists(p.orderId) }); }
    if (x.orderExists(p.orderId)) return res.json({ ...view(after), committed: true });
    const d = p.draft || {};
    const method = d.type === 'delivery' && x.codOn() ? 'cod' : 'later';
    const change = method === 'cod' && [500, 1000].includes(Number(req.body.change)) ? Number(req.body.change) : 0;
    if (after.status === 'waiting') { after.status = 'cancelled'; after.cancelledAt = now(); after.cancelledBy = 'customer (pay later)'; await save(after); }
    try { await commitDraft(after, { instead: method, change }); } catch (e) { return bad(res, e.message); }
    res.json({ ...view(after), committed: true, method });
  });
  // The QR as a picture  // The QR as a picture (phones cannot show an SVG in every place).
  app.get('/api/pay/fonepay/:ref/qr.png', async (req, res) => {
    const p = find(str(req.params.ref, 40));
    if (!p || !p.qr) return res.sendStatus(404);
    try {
      const png = await QRCode.toBuffer(p.qr, { type: 'png', margin: 2, width: 640, errorCorrectionLevel: 'M' });
      res.set('Content-Type', 'image/png').set('Cache-Control', 'private, max-age=600').send(png);
    } catch (e) { console.error(`Fonepay QR picture ${p.ref}: ${e.message}`); res.sendStatus(500); }
  });
  // Where a payment stands. Asks Fonepay at once when the last answer is older than 2.5 s.
  // Cloudflare puts every customer behind a few addresses, so this route is limited per payment, not per address.
  const looks = new Map();
  app.get('/api/pay/fonepay/:ref', async (req, res) => {
    let p = find(str(req.params.ref, 40));
    if (!p) return res.sendStatus(404);
    // Who may look: the customer with the order key; staff, the rider and the owner for counter and door payments.
    if (p.for === 'order' ? !(req.query.key && String(req.query.key) === p.key) && !x.isStaff(req) : !x.isStaff(req)) return res.sendStatus(404);
    const l = looks.get(p.ref) || { n: 0, at: Date.now() };
    if (Date.now() - l.at > 15 * 60e3) { l.n = 0; l.at = Date.now(); }
    l.n += 1; looks.set(p.ref, l);
    if (looks.size > 5000) looks.clear();
    if (l.n > 1200) return res.status(429).json({ error: 'Too many checks. Please wait a minute.' });
    p.lookAt = Date.now();
    if (['waiting', 'expired', 'cancelled'].includes(p.status) && Date.now() - ms(p.checkedAt) > 2500) p = await check(p);
    if (p.status === 'waiting' && Date.now() > ms(p.expiresAt) + 30e3) { p.status = 'expired'; await save(p); if (x.onExpired) await Promise.resolve(x.onExpired(p)).catch(() => {}); }
    if (p.status === 'paid' && p.for === 'order' && !p.committed) await commitDraft(p, { paid: true }).catch((e) => console.error(`Fonepay commit ${p.orderId}: ${e.message}`));
    const v = view(p);
    delete v.qr; // the picture has it; the status answer does not need it
    if (p.for === 'order') v.committed = x.orderExists(p.orderId);
    res.json(v);
  });
  // Staff: a QR for a bill being taken, a waiting bill, or any counter amount.
  app.post('/api/desk/fonepay/start', desk, json, async (req, res) => {
    if (!counterOn()) return res.status(409).json({ error: 'Fonepay QR with the amount is switched off. Use the printed QR.', code: 'off' });
    const b = req.body || {};
    const purpose = ['bill', 'settle', 'counter'].includes(b.purpose) ? b.purpose : 'bill';
    try {
      const p = await start({ amount: b.amount, purpose, billId: str(b.billId, 40) || 'COUNTER', orderId: str(b.orderId, 40), by: who(req), note: str(b.note, 80) });
      res.json(view(p));
    } catch (e) { if (e.code === 'amount') return bad(res, e.message); console.error(`Fonepay start (counter): ${e.message}`); res.status(424).json({ error: 'Fonepay is not answering. Use the printed QR this time.', code: 'fonepay' }); }
  });
  // The rider at the door: a QR for his own delivery's amount.
  app.post('/api/driver/orders/:id/fonepay', rider, json, async (req, res) => {
    if (!counterOn()) return res.status(409).json({ error: 'Fonepay QR with the amount is switched off. Show the printed QR.', code: 'off' });
    const o = orders.get().find((r) => r.id === req.params.id);
    if (!o) return res.sendStatus(404);
    if (req.session.role === 'driver' && !(o.driver && x.myId && o.driver.id === x.myId(req))) return res.status(403).json({ error: 'That delivery is not yours.' });
    if (o.paid) return bad(res, 'This order is already paid.');
    try {
      const p = await start({ amount: x.dueOf(o), purpose: 'rider', orderId: o.id, billId: o.billNo || o.id, by: who(req) });
      res.json(view(p));
    } catch (e) { console.error(`Fonepay start (rider ${o.id}): ${e.message}`); res.status(424).json({ error: 'Fonepay is not answering. Show the printed QR this time.', code: 'fonepay' }); }
  });
  // Staff close the QR: nothing is saved; if the customer pays anyway, the clock still catches it (owner told).
  app.post('/api/desk/fonepay/:ref/cancel', allow('admin', 'staff', 'driver'), json, async (req, res) => {
    const p = find(str(req.params.ref, 40));
    if (!p) return res.sendStatus(404);
    if (p.status === 'waiting') { p.status = 'cancelled'; p.cancelledAt = now(); p.cancelledBy = who(req); await save(p); }
    res.json(view(p));
  });
  // Owner: is the connection working? (logs in and fetches the bank list)
  app.get('/api/admin/fonepay/test', allow('admin'), async (req, res) => {
    if (!ready()) return res.json({ ok: false, error: `Not set up: ${['FONEPAY_USERNAME', 'FONEPAY_PASSWORD', 'FONEPAY_TERMINAL_ID'].filter((k) => !process.env[k]).join(', ') || 'the Fonepay key'} missing on the server.` });
    try { tok = null; const list = await banks(''); answered(); res.json({ ok: true, banks: list.length, names: list.slice(0, 60).map((b) => b.name), apps: list.slice(0, 60) }); } catch (e) { res.json({ ok: false, error: e.message }); }
  });
  app.get('/api/admin/fonepay/payments', allow('admin'), (req, res) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day || '')) ? String(req.query.day) : '';
    const np = (iso) => new Date(ms(iso) + 5.75 * 3600e3).toISOString().slice(0, 10);
    const rows = book.get().rows.filter((p) => !day || np(p.createdAt) === day).slice(-300).reverse().map((p) => ({ ...view(p), by: p.by, createdAt: p.createdAt, problem: p.problem || '', manual: p.manual || null, usedFor: p.used || null }));
    res.json({ rows });
  });
  // Owner only: mark a payment paid by hand (seen in the bank, screen never turned green), with a reason.
  app.post('/api/admin/fonepay/:ref/mark-paid', allow('admin'), json, async (req, res) => {
    const p = find(str(req.params.ref, 40));
    if (!p) return res.sendStatus(404);
    const reason = str(req.body && req.body.reason, 200);
    if (!reason) return bad(res, 'Write why (for example: seen in the bank statement).');
    if (p.status === 'paid') return res.json(view(p));
    p.manual = { by: who(req), at: now(), reason };
    p.status = 'paid'; p.paidAt = now();
    await save(p);
    audit(who(req), 'fonepay-mark-paid', `${p.ref} ${reason}`);
    if (p.for === 'order') await commitDraft(p, { paid: true }).catch((e) => console.error(e.message));
    await Promise.resolve(x.onPaid ? x.onPaid(p) : null).catch(() => {});
    res.json(view(p));
  });

  function addToBackup(zip) { zip.addFile('fonepay-payments.json', Buffer.from(JSON.stringify(book.get(), null, 1))); }
  async function restoreFromBackup(read) {
    const old = read('fonepay-payments.json');
    if (!old || !Array.isArray(old.rows)) return {};
    const d = book.get();
    const have = new Set(d.rows.map((r) => r.ref));
    const add = old.rows.filter((r) => r && r.ref && !have.has(r.ref));
    if (add.length) { d.rows = d.rows.concat(add).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))); await book.set(d); }
    return { fonepay: add.length };
  }
  return { ready, use, find, check, tick, view, customerOn, counterOn, startDraft, commitDraft, withBanks, addToBackup, restoreFromBackup, _login: login };
};
