'use strict';
/*
 * Version 25 (23 Dec 2026): the owner hears about a fault while it happens. On 18 Dec one counter phone was refused the
 * same thing 41 times in half an hour and nobody knew. When the server refuses one action again and again, or fails
 * several times, one email goes to the owner's address and a line under the bell; the same thing at most every 6 hours.
 */
const WINDOW = 10 * 60e3;
const QUIET = 6 * 3600e3;
// Refusals that belong to normal use: wrong passwords and codes, "why is it taken off", the owner's password.
// 'fonepay' = Fonepay does not answer: server/fonepay.js tells the owner itself.
const NORMAL = new Set(['reason', 'owner', 'rider', 'locked', 'newer', 'fonepay']);

module.exports = function watch({ app, tell }) {
  const seen = new Map(); // "what" -> [times]
  const told = new Map();
  function count(key, max, title, text) {
    const t = Date.now();
    const list = (seen.get(key) || []).filter((v) => t - v < WINDOW);
    list.push(t);
    seen.set(key, list);
    if (list.length < max || t - (told.get(key) || 0) < QUIET) return;
    told.set(key, t);
    tell(title, `${text(list.length)}\n\nThis was sent by the website itself. The same thing is not sent again for 6 hours.`);
  }
  setInterval(() => { const t = Date.now(); for (const [k, v] of seen) if (t - v[v.length - 1] > WINDOW) seen.delete(k); }, WINDOW).unref();

  // Ids out of the path, so one kind of action is counted together.
  const kind = (p) => p.replace(/\/(?=[^/]*\d)[^/]{5,}/g, '/…');
  app.use('/api', (req, res, next) => {
    const send = res.json.bind(res);
    let body = null;
    res.json = (b) => { body = b; return send(b); };
    res.on('finish', () => {
      const s = res.statusCode;
      const what = `${req.method} ${kind(req.originalUrl.split('?')[0])}`;
      if (s >= 500) return count(`fail ${what}`, 5, 'The website had errors', (n) => `The website failed ${n} times in 10 minutes at: ${what}.`);
      // Refusals at the counter, and orders or bookings that customers cannot send.
      const watched = /^\/api\/(desk|driver|orders|bookings)\b/.test(req.originalUrl) && req.method !== 'GET';
      if (!watched || s < 400 || s === 401 || (body && NORMAL.has(body.code))) return undefined;
      const why = String((body && body.error) || `code ${s}`).slice(0, 160);
      return count(`no ${what} ${why.replace(/\d+/g, '#')}`, 10, 'Something is refused again and again', (n) => `The website refused the same action ${n} times in 10 minutes.\n\nWhat: ${what}\nWhat the screen says: ${why}${req.session && req.session.name ? `\nLogin: ${req.session.name}` : ''}`);
    });
    next();
  });
};
