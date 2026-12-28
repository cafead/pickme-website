'use strict';
// One press, one time (28 Dec 2026, found by the check of Arpana's iPad app): when the answer to "add this expense" is lost on
// the way, the app says so and she presses again. The iPad sends the same X-PM-Once id with the second press, and gets the first
// answer again instead of a second expense, deposit, delivery, wage or gift of points. It works for every POST of an owner's
// sign-in, so no route needs its own guard. Kept in memory for 15 minutes: long enough for a second press, and nothing private
// (a new login's password) is written to the disk.
const crypto = require('crypto');
const KEEP = 15 * 60e3;
const MOST = 400;

module.exports = function once(readSession) {
  const kept = new Map(); // key -> { at, answer: Promise<{ status, body } | null> }
  const tidy = () => {
    const old = Date.now() - KEEP;
    for (const [k, v] of kept) if (v.at < old || kept.size > MOST) kept.delete(k); else break; // oldest first
  };
  return async (req, res, next) => {
    const id = String(req.headers['x-pm-once'] || '');
    if (req.method !== 'POST' || !/^[a-zA-Z0-9_-]{12,60}$/.test(id)) return next();
    const ses = readSession(req);
    if (!ses || ses.role !== 'admin') return next();
    tidy();
    const key = crypto.createHash('sha256').update([req.headers['x-pm-auth'] || req.headers.cookie || '', req.originalUrl, id].join('\n')).digest('hex');
    const have = kept.get(key);
    if (have) {
      const a = await have.answer; // the first one may still be working
      if (a) return res.status(a.status).set('X-PM-Again', '1').json(a.body);
    }
    let give;
    kept.set(key, { at: Date.now(), answer: new Promise((r) => { give = r; }) });
    const json = res.json.bind(res);
    let told = false;
    // Only a job that was done is remembered; a refusal or a fault may be tried again.
    const tell = (a) => { if (told) return; told = true; if (!a) kept.delete(key); give(a); };
    res.json = (body) => { tell(res.statusCode < 400 ? { status: res.statusCode, body } : null); return json(body); };
    res.on('finish', () => tell(null));
    // A lost connection does not stop the job on the server: wait for its answer, but not for ever.
    const t = setTimeout(() => tell(null), 3 * 60e3); if (t.unref) t.unref();
    return next();
  };
};
