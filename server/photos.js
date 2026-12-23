'use strict';
/*
 * Version 25 (23 Dec 2026): lighter photos. A page asks for a photo in the width it shows (/uploads/<file>?w=480) and
 * gets a small WebP copy, made once and kept in DATA_DIR/small-photos. The photo as it was uploaded is never changed,
 * and without ?w= (admin, print, old apps) it is served as before. Without the `sharp` package, or when a photo cannot
 * be read, the original goes out.
 */
const fs = require('fs');
const path = require('path');

const WIDTHS = [160, 320, 480, 640, 960, 1280, 1600];
const NAME = /^([a-f0-9]{16,40})\.(png|jpe?g|webp)$/;

module.exports = function photos({ app, DATA_DIR, UPLOADS }) {
  let sharp = null;
  try { sharp = require('sharp'); sharp.cache(false); sharp.concurrency(1); } catch (e) { console.error('Small photos are off:', e.message); }
  const DIR = path.join(DATA_DIR, 'small-photos');
  fs.mkdirSync(DIR, { recursive: true });
  const making = new Map();
  let line = Promise.resolve(); // one photo at a time, so a first visit never fills the memory

  async function make(file, w, out) {
    const src = path.join(UPLOADS, file);
    const img = sharp(await fs.promises.readFile(src), { failOn: 'none' });
    const meta = await img.metadata();
    if ((meta.pages || 1) > 1) return false; // a moving picture stays as it is
    const tmp = `${out}.${process.pid}.tmp`;
    await img.rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78, effort: 4 }).toFile(tmp);
    await fs.promises.rename(tmp, out);
    return true;
  }

  app.get('/uploads/:file', async (req, res, next) => {
    const m = NAME.exec(req.params.file);
    const asked = Math.round(Number(req.query.w));
    if (!sharp || !m || !(asked > 0)) return next();
    const w = WIDTHS.find((v) => v >= asked) || WIDTHS[WIDTHS.length - 1];
    const out = path.join(DIR, `${m[1]}-${w}.webp`);
    try {
      if (!fs.existsSync(out)) {
        if (!fs.existsSync(path.join(UPLOADS, req.params.file))) return next();
        if (!making.has(out)) {
          const job = line.catch(() => {}).then(() => make(req.params.file, w, out));
          line = job;
          making.set(out, job);
          const done = () => making.delete(out);
          job.then(done, done);
        }
        if (!(await making.get(out))) return next();
      }
    } catch (e) { console.error(`Small photo ${req.params.file}: ${e.message}`); return next(); }
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.set('Cache-Control', 'public, max-age=2592000');
    res.type('image/webp');
    return res.sendFile(out, (e) => { if (e && !res.headersSent) next(); });
  });
  return { WIDTHS };
};
