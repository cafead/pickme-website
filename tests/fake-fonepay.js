'use strict';
// A stand-in for Fonepay's merchant API, for local tests only (node tests/fake-fonepay.js <port> <DATA_DIR>).
// Checks the Basic login, the bearer token and the RSA signature of every body against the cafe's public key, like
// the real one is described in "Checkout Intent Flow" v1.10. /fake/pay?ref=&amount=&status= sets what Fonepay answers.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.argv[2] || 3999);
const DATA = process.argv[3] || '/tmp/x';
const USER = process.env.FONEPAY_USERNAME || 'pickme.test';
const PASS = process.env.FONEPAY_PASSWORD || 'secret-test';
const BASE = '/api/merchant/third-party/v2';
const qrs = new Map(); // ref -> { amount, status, paid }
const tokens = new Set();
let calls = { login: 0, qr: 0, status: 0, banks: 0, badSig: 0 };
const pub = () => JSON.parse(fs.readFileSync(path.join(DATA, 'fonepay-key.json'), 'utf8')).publicKeyPem;
const sigOk = (body, sig) => { try { return crypto.createVerify('RSA-SHA256').update(body).verify(pub(), String(sig || ''), 'base64'); } catch { return false; } };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/fake/pay') {
      const q = qrs.get(u.searchParams.get('ref'));
      if (!q) return send(res, 404, { message: 'no such ref' });
      q.status = u.searchParams.get('status') || 'success';
      if (u.searchParams.get('amount')) q.paidAmount = u.searchParams.get('amount');
      return send(res, 200, { ok: true });
    }
    if (u.pathname === '/fake/calls') return send(res, 200, calls);
    if (u.pathname === '/fake/expire-token') { tokens.clear(); return send(res, 200, { ok: true }); }
    if (!sigOk(body, req.headers.signature)) { calls.badSig += 1; return send(res, 401, { message: 'Invalid signature', status: 401 }); }
    if (u.pathname === `${BASE}/login`) {
      calls.login += 1;
      const want = `Basic ${Buffer.from(`${USER}:${PASS}`).toString('base64')}`;
      let j = {}; try { j = JSON.parse(body); } catch { /* */ }
      if (req.headers.authorization !== want || j.username !== USER || j.password !== PASS) return send(res, 401, { message: 'Bad credentials', status: 401 });
      const t = crypto.randomBytes(16).toString('hex');
      tokens.add(t);
      return send(res, 200, { username: USER, accessToken: `Bearer ${t}`, refreshToken: 'r', tokenType: 'Bearer', expiresIn: 3600 });
    }
    const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!tokens.has(bearer)) return send(res, 401, { message: 'Unauthorized', status: 401 });
    if (u.pathname === `${BASE}/generate-intent-qr` && req.method === 'POST') {
      calls.qr += 1;
      const j = JSON.parse(body);
      if (!/^[A-Za-z0-9]{1,30}$/.test(j.referenceLabel || '')) return send(res, 400, { message: { referenceLabel: 'Reference label must contain only alphanumeric characters' }, status: 400 });
      if (qrs.has(j.referenceLabel)) return send(res, 409, { message: 'Duplicate reference label', status: 409 });
      if (!(j.amount >= 1 && j.amount <= 9999999)) return send(res, 400, { message: { amount: 'bad' }, status: 400 });
      if (j.terminalId !== (process.env.FONEPAY_TERMINAL_ID || '2222090012345678')) return send(res, 409, { message: 'Terminal detail not found', status: 409 });
      qrs.set(j.referenceLabel, { amount: j.amount, status: 'pending' });
      const qr = `00020101021226510011fonepay.com0603144${j.terminalId}5303524540${String(j.amount.toFixed(2)).length}${j.amount.toFixed(2)}5802NP5912PICK ME CAFE6007HETAUDA62${j.referenceLabel}6304abcd`;
      return send(res, 202, { qrString: qr, qrMessage: qr, qrDisplayName: 'PICK ME CAFE', status: 'Success', terminalId: 501, prn: j.referenceLabel, websocketId: 'wss://example.invalid/x', location: 'HETAUDA', fonepayPanNumber: j.terminalId });
    }
    if (u.pathname === `${BASE}/banks/list` && req.method === 'GET') {
      calls.banks += 1;
      return send(res, 200, { bankDetails: [{ bankName: 'Nabil Bank', bankCode: 'NARBNPKA', bankIcon: 'https://example.com/nabil.png', packageName: 'com.f1soft.nabilmbank.activities.main', intentScheme: 'NARBNPKA://payment' }, { bankName: 'Laxmi Sunrise', bankCode: 'LXBLNPKA', bankIcon: 'https://example.com/l.png', packageName: 'com.lxblnpka.app', intentScheme: 'LXBLNPKA://payment' }] });
    }
    if (u.pathname === `${BASE}/thirdPartyDynamicQrGetStatus` && req.method === 'POST') {
      calls.status += 1;
      const j = JSON.parse(body);
      const q = qrs.get(j.referenceLabel);
      if (!q) return send(res, 500, { message: 'An unexpected error occurred', status: 500 });
      return send(res, 200, { prn: j.referenceLabel, merchantCode: j.terminalId, paymentStatus: q.status, fonepayTraceId: q.status === 'success' ? 3301232 : null, requestedAmount: q.amount.toFixed(2), totalTransactionAmount: q.paidAmount || q.amount.toFixed(2), paymentMessage: q.status === 'success' ? 'Payment success' : 'Pending' });
    }
    send(res, 404, { message: 'not found' });
  });
}).listen(PORT, () => console.log(`fake Fonepay on ${PORT}`));
