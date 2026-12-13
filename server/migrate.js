'use strict';
/*
 * Moving the website to another Railway service (13 Dec 2026: from the cafe's trial account to Dipendra's).
 * Off unless the Railway variable MIGRATE_KEY is set (32 characters or more) on both services.
 *  - Old service: GET /api/migrate/export with header X-Migrate-Key = a zip of the whole DATA_DIR.
 *  - New service: POST /api/migrate/pull (same header; MIGRATE_FROM = the old site's address) downloads that zip
 *    into DATA_DIR/.migrate-incoming.zip and restarts. At the next start, before anything reads DATA_DIR,
 *    bootImport() moves the files there into DATA_DIR/.migrate-before-<time>/ and unpacks the zip.
 *  - GET /api/migrate/info (same header) lists the files and sizes, to compare the two sides.
 * Remove MIGRATE_KEY from both services once the move is done.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const AdmZip = require('adm-zip');

const KEY = String(process.env.MIGRATE_KEY || '');
const ON = KEY.length >= 32;
const INCOMING = '.migrate-incoming.zip';
const skip = (name) => name.startsWith('.migrate') || name === 'lost+found';

function keyOk(req) {
  const got = Buffer.from(String(req.get('x-migrate-key') || ''));
  const want = Buffer.from(KEY);
  return ON && got.length === want.length && crypto.timingSafeEqual(got, want);
}

function walk(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!base && skip(e.name)) continue;
    const rel = base ? `${base}/${e.name}` : e.name;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full, rel));
    else if (e.isFile()) out.push({ rel, full, size: fs.statSync(full).size });
  }
  return out;
}

function bootImport(DATA_DIR) {
  const zipFile = path.join(DATA_DIR, INCOMING);
  if (!fs.existsSync(zipFile)) return;
  const aside = path.join(DATA_DIR, `.migrate-before-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  try {
    const zip = new AdmZip(zipFile);
    fs.mkdirSync(aside, { recursive: true });
    for (const name of fs.readdirSync(DATA_DIR)) {
      if (skip(name)) continue;
      fs.renameSync(path.join(DATA_DIR, name), path.join(aside, name));
    }
    zip.extractAllTo(DATA_DIR, true);
    fs.unlinkSync(zipFile);
    console.log(`Migration: data unpacked from the old site (${zip.getEntries().length} files); earlier files kept in ${path.basename(aside)}`);
  } catch (e) {
    console.error('Migration: unpacking failed, nothing changed after this point', e && e.stack ? e.stack : e);
    try { fs.renameSync(zipFile, `${zipFile}.failed`); } catch { /* ignore */ }
  }
}

function routes(app, DATA_DIR) {
  if (!ON) return;
  console.log('Migration routes are on (MIGRATE_KEY is set)');
  app.get('/api/migrate/info', (req, res) => {
    if (!keyOk(req)) return res.status(404).end();
    const files = walk(DATA_DIR).map(({ rel, size }) => ({ rel, size }));
    res.json({ files: files.length, bytes: files.reduce((n, f) => n + f.size, 0), list: files });
  });
  app.get('/api/migrate/export', (req, res) => {
    if (!keyOk(req)) return res.status(404).end();
    const zip = new AdmZip();
    for (const f of walk(DATA_DIR)) zip.addFile(f.rel, fs.readFileSync(f.full));
    const tmp = path.join(os.tmpdir(), `pm-export-${Date.now()}.zip`);
    zip.writeZip(tmp);
    res.set('Cache-Control', 'no-store');
    res.download(tmp, 'pickme-data.zip', () => fs.unlink(tmp, () => {}));
  });
  app.post('/api/migrate/pull', async (req, res) => {
    if (!keyOk(req)) return res.status(404).end();
    const from = String(process.env.MIGRATE_FROM || '').replace(/\/+$/, '');
    if (!/^https?:\/\//.test(from)) return res.status(400).json({ error: 'MIGRATE_FROM is not set' });
    const r = await fetch(`${from}/api/migrate/export`, { headers: { 'X-Migrate-Key': KEY } });
    if (!r.ok) return res.status(502).json({ error: `Old site answered ${r.status}` });
    const buf = Buffer.from(await r.arrayBuffer());
    const entries = new AdmZip(buf).getEntries().length; // throws on a broken zip
    fs.writeFileSync(path.join(DATA_DIR, `${INCOMING}.part`), buf);
    fs.renameSync(path.join(DATA_DIR, `${INCOMING}.part`), path.join(DATA_DIR, INCOMING));
    res.json({ ok: true, bytes: buf.length, files: entries, restarting: true });
    console.log(`Migration: ${entries} files downloaded from ${from}; restarting to unpack them`);
    setTimeout(() => process.exit(1), 800);
  });
}

module.exports = { bootImport, routes };
