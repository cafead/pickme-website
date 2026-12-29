#!/usr/bin/env node
// A fix can reach the iPad by itself only when the app's native parts are the ones it was built with. native.json holds their
// label ("o1") and a fingerprint of the packages, app.config.js and the icons.
//   node scripts/native-hash.js --check   exits 1 when they differ (the update workflow uses it): build a new version instead
//   node scripts/native-hash.js --bump    new native parts: next label and fingerprint, then a new version through TestFlight
//   node scripts/native-hash.js --write   the same label, a new fingerprint (only before the first build with that label)
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const at = (f) => path.join(__dirname, '..', f); const read = (f) => fs.readFileSync(at(f));
const lock = JSON.parse(read('package-lock.json')).packages; const dev = JSON.parse(read('package.json'));
const h = crypto.createHash('sha256');
h.update(JSON.stringify(dev.dependencies)); h.update(JSON.stringify(Object.entries(lock).filter(([k, v]) => k && !v.dev).map(([k, v]) => [k, v.version]).sort()));
h.update(read('app.config.js')); for (const f of ['assets/icon.png']) h.update(read(f));
const now = h.digest('hex').slice(0, 16); const kept = JSON.parse(read('native.json')); const how = process.argv[2];
if (how === '--bump' || how === '--write') {
  const next = { runtime: how === '--bump' ? `o${Number(kept.runtime.slice(1)) + 1}` : kept.runtime, hash: now };
  fs.writeFileSync(at('native.json'), `${JSON.stringify(next).replace(/([{,:])/g, '$1 ').replace('}', ' }').replace(/ :/g, ':')}\n`); console.log(next);
} else {
  console.log(now, kept.runtime, now === kept.hash ? 'the same native parts' : 'NOT the native parts of the last build');
  if (how === '--check' && now !== kept.hash) process.exit(1);
}
