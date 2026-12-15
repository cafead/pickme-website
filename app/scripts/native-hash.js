#!/usr/bin/env node
// Over-the-air updates (version 16, 29 Nov 2026).
// A phone can take a JavaScript update over the air only if its native parts (the modules inside the APK / iPhone app)
// are the same as the ones the update was made with. app/native.json holds the runtime label ("n1", "n2", ...) and a
// fingerprint of everything native: the packages, app.json (permissions, plugins, icons) and the files it points to.
//
//   node scripts/native-hash.js          prints the fingerprint and whether it matches native.json
//   node scripts/native-hash.js --check  exits 1 when it does not match (the GitHub workflow uses this)
//   node scripts/native-hash.js --bump   new native parts: next runtime label + new fingerprint (then build new apps)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dir = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(dir, f));

function fingerprint() {
  const h = crypto.createHash('sha256');
  const pkg = JSON.parse(read('package.json'));
  const deps = Object.entries(pkg.dependencies || {}).sort(([a], [b]) => a.localeCompare(b));
  h.update(JSON.stringify(deps));
  const appJson = read('app.json');
  // The iPad settings (3 Dec 2026) change only the iPhone / iPad build, not the Android app, so they are read as
  // before (iPhone only) and an Android phone keeps getting updates over the air on the same runtime.
  h.update(String(appJson).replace('"supportsTablet": true', '"supportsTablet": false').replace(/,\n\s*"requireFullScreen": true/, '')
    // 13 Dec 2026: Google Play refused photo-reading permissions; saving the payment QR needs none (Android 13+),
    // so they are blocked. That changes only the Android manifest, not what the JavaScript can call: same runtime.
    .replace(/,\n\s*"android\.permission\.READ_MEDIA_(IMAGES|VIDEO|VISUAL_USER_SELECTED)"/g, ''));
  // Files app.json points to (icons, splash, notification icon) are built into the app.
  for (const f of [...new Set(String(appJson).match(/\.\/assets\/[\w./-]+/g) || [])].sort()) if (fs.existsSync(path.join(dir, f))) h.update(read(f));
  if (fs.existsSync(path.join(dir, 'google-services.json'))) h.update(read('google-services.json'));
  // Config plugins of this app (9 Dec 2026: the Fonepay bank apps it may look for) and the list they read.
  for (const f of ['plugins/with-bank-queries.js', 'src/fonepay-banks.json']) if (fs.existsSync(path.join(dir, f))) h.update(read(f));
  // app.config.js, without the lines that change on every build (version numbers come from the environment).
  // The test-build lines at the end (GitHub emulator / simulator tests only) are left out too.
  // 15 Dec 2026: the PM_RUNTIME lines (an update published again for an older runtime) change no native part either.
  h.update(String(read('app.config.js')).replace(/^.*STORE_VERSION = .*$/m, '').replace(/\n\/\/ test build:[\s\S]*$/, '\n')
    .replace(/^\/\/ PM_RUNTIME[^\n]*\n\/\/[^\n]*\nconst RUNTIME = [^\n]*\n/m, '').replace(/\bRUNTIME,/g, 'NATIVE.runtime,'));
  return h.digest('hex').slice(0, 16);
}

const file = path.join(dir, 'native.json');
const now = JSON.parse(fs.readFileSync(file, 'utf8'));
const fp = fingerprint();
const arg = process.argv[2];
if (arg === '--bump') {
  const n = Number(String(now.runtime).replace(/\D/g, '')) || 0;
  const next = { ...now, runtime: `n${n + 1}`, hash: fp, note: 'Bump the runtime only when native parts change; then build new apps (GitHub APK + EAS for iPhone).' };
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
  console.log(`runtime ${now.runtime} -> ${next.runtime}, fingerprint ${fp}`);
} else if (arg === '--check') {
  if (fp !== now.hash) { console.error(`Native parts changed (fingerprint ${fp}, native.json has ${now.hash}). Run: cd app && node scripts/native-hash.js --bump`); process.exit(1); }
  console.log(`same native parts (${now.runtime})`);
} else console.log(`${fp} ${fp === now.hash ? 'matches' : 'DIFFERS from'} native.json (${now.runtime})`);
